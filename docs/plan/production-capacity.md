# Production capacity plan

> [Docs](../README.md) › [Roadmap](roadmap.md) › Production capacity · [I28 plan](iterations/I28-capacity-load-tests.md) · [Load test report](../../evals/reports/2026-11-26_I28_load-test.md)

How many users FilmSearch holds, on which servers, what each step of growth costs and requires, and which signals
in the monitoring call for the next step. Written for the owner before the public launch (I25), from load tests of
the real stack squeezed into the CPU and memory of small VPS sizes ([I28](iterations/I28-capacity-load-tests.md),
[how](../runbooks/load-testing.md)). Prices are list prices of late 2026, rounded; check them before buying.

**Contents:** [Summary](#1-summary) · [Service levels](#2-service-levels) · [From users to load](#3-from-users-to-load) ·
[What one server holds](#4-what-one-server-holds-measured) · [Steps of growth](#5-steps-of-growth) ·
[Cost](#6-cost) · [Monitoring](#7-monitoring-what-to-react-to-and-what-to-watch) · [Checking it](#8-checking-the-plan)

## 1. Summary

- **The launch is safe on the smallest sensible server.** A public demo gets tens to a few thousand users a day; one
  VM with 2 vCPU / 4 GB holds ~15 000 users a day with headroom (measured, then discounted for slower cloud cores),
  30 000 with two web processes.
- **The first limit is the Next.js server, not the API, the database or the AI.** One Node process works on one core
  and serves every page, the cached ones too. The cheap levers come first: more web processes on the same host, then
  a CDN in front of the movie pages (they are anonymous and cacheable already).
- **One host carries the store up to ~120 000 users a day** (8 vCPU; more with a CDN in front). Before that, availability and data safety, not
  load, decide the next steps: a managed PostgreSQL with point-in-time recovery, then several app hosts, which needs
  code changes (in-memory caches, rate limits, page cache and keys are per process today).
- **The AI model tier decides the bill.** On the budget models of today the AI costs about as much as the servers;
  a mid-tier model costs 10–40× the servers, a frontier model 30–110×. For a real store the rights to the movies and
  the card fees are bigger than both.
- **Monitoring has no alerts today.** Before the launch: an external uptime check, nightly offsite backups, the budget
  caps. From step 1: a metrics backend with the alert rules of §7.

| Step | Users a day | Server(s) | AWS / Azure per month | + AI, tier 1 / 2 / 3 |
|---|---|---|---|---|
| 0 Demo | ≤ 2 000 | 1 VM 2 vCPU / 4 GB | $30 / $35 | $15 / $310 / $920 |
| 1 Small store | ≤ 20 000 | 1 VM 2 vCPU / 8 GB, 2 web processes | $80 / $95 | $150 / $3 100 / $9 200 |
| 2 Growing | ≤ 50 000 | 1 VM 4 vCPU / 16 GB, 3 web processes, CDN | $200 / $230 | $370 / $7 700 / $23 000 |
| 3 Regional | ≤ 150 000 | App VM 8 vCPU + managed PostgreSQL HA | $850 / $1 000 | $1 100 / $23 000 / $69 000 |
| 4 High availability | ≤ 300 000 | 2–3 app VMs, load balancer, PostgreSQL HA, Redis | $2 200 / $2 700 | $2 200 / $46 000 / $138 000 |

## 2. Service levels

What "the application holds the load" means. The same numbers are the thresholds of the load test
([k6/store.js](../../deploy/loadtest/k6/store.js)) and the alert levels of §7.

| What the user does | Target (p95, at the server) | Why |
|---|---|---|
| Opens a page that is cached (movie pages after the first view) | < 300 ms | Search engines and Core Web Vitals (LCP ≤ 2.5 s on a phone includes the network and the browser) |
| Opens any page (catalog, genre, a movie page rendered for the first time) | < 1 s | Same; crawlers fetch mostly uncached pages |
| Searches (hybrid with query understanding) | < 2.5 s | It contains two model calls of ~1.7 s on a new query; a repeated query is ~0.1 s |
| Sends a chat message: first byte of the stream | < 1.5 s | The stream starts at once (`message.started`); the answer itself depends on the model (3–9 s with DeepSeek, [product owner](../handbook/product-owner.md#speed)) |
| Any action fails (5xx, timeout, broken stream) | < 1 % | |
| Availability | 99.5 % a month (3.6 h down) | One server, deploys of a few seconds, no failover: realistic for a demo or a small shop. 99.9 % needs a second server (step 4) |

## 3. From users to load

The load tests count **user actions per second** (one click: a page with the two API calls the browser makes after
it, a search, a chat turn, a purchase). Users become actions through a traffic model:

| Assumption | Value | Note |
|---|---|---|
| Actions per visit | 8: 6.2 pages, 1.1 searches, 0.5 chat turns, 0.16 purchase attempts | The mix of the load test (78 / 14 / 6 / 2 %). Purchases are 8× a real store's conversion (2–3 % of visits): writes are tested on the safe side |
| Length of a visit | 6 minutes (45 s between actions) | |
| Visits per daily user | 1 | "Users per day" below = visits per day |
| Share of the day in the busiest hour | 12 % | An evening peak: movies are chosen after work, in three time zones close to each other (en, ru, sv) |
| Busiest minute / busiest hour | 2× | Spikes: a newsletter, a post, a crawler burst |

Peak actions per second = users per day × 0.12 × 8 / 3600 × 2 ≈ **users per day / 1 900**. Users online at the peak
≈ users per day × 0.12 × (6 / 60) × 2 ≈ **users per day / 40**.

| Users per day | Users online at the peak | Peak actions/s | Peak HTTP requests/s | Chat turns a day |
|---|---|---|---|---|
| 100 | 3 | 0.05 | 0.1 | 50 |
| 1 000 | 25 | 0.5 | 1.3 | 500 |
| 10 000 | 250 | 5 | 13 | 5 000 |
| 50 000 | 1 250 | 26 | 67 | 25 000 |
| 200 000 | 5 000 | 105 | 270 | 100 000 |
| 500 000 | 12 500 | 260 | 670 | 250 000 |

**Crawlers come on top.** The catalog is ~3 000 pages (1 000 movies × 3 languages, genres, catalog pages). Googlebot
and Bingbot crawl a site this size with well under one request per second; AI crawlers (GPTBot, ClaudeBot, Bytespider)
can burst at 5–10 requests per second for minutes. Their pages are mostly **uncached** (a crawler reads every page
once), the most expensive kind. Plan 2–5 actions/s of headroom for them, measure them with
[bots.mjs](../../tools/seo-audit/README.md#crawler-visits-botsmjs), and limit abusive ones in Caddy if needed.

**What is realistic.** A pet project with a public demo: 10–100 users a day. A small specialized store with
marketing: 1 000–10 000. A successful regional store in three languages: 50 000. 200 000 a day is the realistic
maximum for this kind of shop (a catalog of thousands, not millions, of movies; big platforms sell the same movies);
500 000 is shown to see where the architecture itself has to change.

## 4. What one server holds (measured)

The whole stack (Caddy, Next.js, API, Worker, PostgreSQL) on one host, as in the demo, under the mix of §3
([report](../../evals/reports/2026-11-26_I28_load-test.md)). "Holds" = every service level of §2 met. The laptop's
cores are faster than a cloud vCPU, so the plan divides by **1.5**; it then keeps **40 % headroom** (the capacity
ticket of §7 fires at 60 % CPU) because the cliff is steep: every size went from fast to unusable within one ×1.5 step
of the load.

| Host | `WEB_REPLICAS` | Holds on the laptop (actions/s) | Planned (÷ 1.5) | Comfortable (× 0.6) | ≈ Users per day (× 1 900) |
|---|---|---|---|---|---|
| 1 vCPU / 1 GB | 1 | 10 | 6.7 | 4 | 7 600 (memory is at its limit: take 2 GB) |
| 2 vCPU / 2–4 GB | 1 | 20 | 13 | 8 | 15 000 |
| 2 vCPU / 4 GB | 2 | 40 | 27 | 16 | 30 000 |
| 4 vCPU / 8 GB | 1 | 60 | 40 | 24 | 45 000 |
| 4 vCPU / 8 GB | 3 | 80 | 53 | 32 | 60 000 |
| 8 vCPU / 16 GB | 4 | 160 | 107 | 64 | 120 000 |

Subtract crawler bursts (§3, 2–5 actions/s) on the small sizes.

**What limits it, in order:**

1. **The Next.js server.** One Node process renders on one core (~1.3 cores with its helper threads) and serves
   *every* page through it, the cached ones too. It costs ~2.5 % of a core per action per second, three times the
   API. Levers: more processes (`WEB_REPLICAS`, needs free cores), a CDN in front of the cached pages (server
   rendering is anonymous and movie pages already send `Cache-Control: s-maxage=3600`, so a CDN can serve them without
   reaching Node at all), making the catalog and genre pages cacheable (they are rendered on every request today:
   `private, no-store`, only their API data is cached). Each process also has its own page cache: with four, only
   50–70 % of the movie page views were cache hits; a shared cache handler or the CDN raises that.
2. **The host's CPU** once the web processes have their cores: API, PostgreSQL and Caddy each need ~0.5–0.8 % of a
   core per action per second.
3. **Not the limit at these sizes:** PostgreSQL (≤ 2 cores, ≤ 600 MB; the catalog is 43 MB), memory (except 1 GB),
   the AI path (search and chat stayed at the provider's latency until the host was full), purchases.

**What a single server cannot give, at any size:** surviving the loss of the host or its disk (backups are a dump
per deploy, not point-in-time), deploys without the ~seconds of held requests, and more than one zone. That, and the
AI bill (§6), drive the steps below as much as the load does.

## 5. Steps of growth

Each step names the load it is for, what to do to get there, what the step costs (details in §6) and the signal of
§7 that says the next step is due. Monthly cost: the AWS / Azure infrastructure of §6.4, plus AI at tier 1.

### Step 0. Demo and launch: up to ~2 000 users a day

- **Infrastructure:** one VM 2 vCPU / 4 GB (a burstable size is fine: the average CPU stays low), 30 GB SSD, the
  compose stack as today, `WEB_REPLICAS=1`. 1 GB of RAM works but leaves no room (the web process sat at its limit).
- **Do before the launch:** an external uptime check; `backup.sh` nightly (cron) and the dumps copied off the server
  (object storage); the provider key's credit limit and `Assistant:MaxTotalTokensPerDay` from §6.2; the Caddy access
  log volume and Docker log rotation (done in I28).
- **Cost:** ~$30 (AWS `t4g.medium`) / ~$35 (Azure `B2s`) + AI $15 at 2 000 users a day.
- **Next step when:** the peak-hour CPU of the web process > 70 % of a core, or the host > 60 %; or the shop starts to
  take real money (then step 1's backups and alerts regardless of load).

### Step 1. Small store: 2 000 – 20 000 users a day

- **Infrastructure:** a fixed-performance VM 2 vCPU / 8 GB (`m7g.large` / `D2as v6`), `WEB_REPLICAS=2`, 60 GB SSD.
- **Actions:** a metrics backend with the alerts of §7 (Grafana Cloud free tier); Cloudflare (free) in front for
  DDoS protection and caching of `/_next/static`; `Maximum Pool Size` in the connection string so that the API's and
  the Worker's pools stay below PostgreSQL's `max_connections` (100); `log_min_duration_statement` for slow queries.
- **Cost:** ~$80 / ~$95 + AI $150 at 20 000 users a day.
- **Next step when:** the host CPU at the peak > 60 % with two web processes; the database > 50 % of the disk.

### Step 2. Growing store: 20 000 – 50 000 users a day

- **Infrastructure:** a VM 4 vCPU / 16 GB, `WEB_REPLICAS=3`, 100 GB SSD.
- **Actions:** **cache the movie pages at the CDN** (they are anonymous and say `s-maxage=3600`; a cache rule for
  `/movies/*`, `/ru/movies/*`, `/sv/movies/*`, purged by the revalidation hook or left to expire): this removes most of
  the web process's work and moves the next step out by 2–3×. Make catalog and genre pages cacheable (a code change).
  Point-in-time recovery (WAL archiving to object storage, or step 3's managed database early). A staging copy for
  risky releases. A retention rule for anonymous conversations (they are the fastest-growing table, ~3–5 KB per turn).
- **Cost:** ~$200 / ~$230 + AI $370 at 50 000 users a day.
- **Next step when:** CPU as above, or the shop needs more than 99.5 % availability or a recovery point better than
  a day.

### Step 3. Regional store: 50 000 – 150 000 users a day

- **Infrastructure:** an app VM 8 vCPU / 32 GB (`WEB_REPLICAS` 4–6, the Worker on the same host; measured alone
  ~120 000 users a day, more with the CDN of step 2 taking the movie pages) and **managed
  PostgreSQL with high availability** (RDS / Azure Flexible Server; both have `pgvector`): the database survives the
  loss of a VM, with point-in-time recovery and a standby in a second zone. CDN and WAF in front.
- **Actions:** the migrations run against the managed database (`migrate` container as today); PgBouncer if the
  connections grow; TMDB imports at night; logs shipped off the host; a commercial TMDB license and Stripe live mode
  are business steps due long before this one.
- **Cost:** ~$850 / ~$1 000 + AI $1 100 at 150 000 users a day.
- **Next step when:** the app host is the single point of failure the shop can no longer afford, or its CPU > 60 %
  even with the CDN.

### Step 4. High availability, the realistic maximum: 150 000 – 300 000 users a day

- **Infrastructure:** 2–3 app hosts in different zones behind a load balancer (or containers on ECS Fargate / Azure
  Container Apps instead of compose), managed PostgreSQL HA one size up, Redis.
- **Code changes first** — the app assumes one API process today:
  - rate limits, the query vector and query understanding caches are in-process memory → Redis (or accept per-host
    limits and caches);
  - the web app's page cache is per process → a shared Next.js cache handler (Redis), and revalidation through it
    (calling every address of `web` works only inside one host's network);
  - data protection keys live in a volume → a shared store (Redis, blob storage), or users are signed out when they
    land on another host;
  - the fake payment gateway keeps sessions in memory → Stripe only;
  - several Workers are fine (the job queue claims rows, ADR-0009); the load balancer's idle timeout ≥ 120 s for
    the chat stream.
- **Cost:** ~$2 200 / ~$2 700 + AI $2 200 at 300 000 users a day.

**Beyond ~300 000 users a day** (shown in §3 up to 500 000) the shape changes: pages served from the CDN first, read
replicas for the catalog and search, the vector index outside PostgreSQL if the catalog grows to millions (S06), and
possibly several regions. That is a different project; for this store it is not a realistic need.

## 6. Cost

Monthly running cost in US dollars: on-demand list prices (730 hours), EU regions, rounded. A one-year
reservation (AWS Savings Plan, Azure Reserved Instance) takes off 30–40 %; a budget VPS provider (Hetzner, OVH) costs
3–5× less than either cloud for the same cores, without the managed services. Sources: the providers' price pages and
calculators via aggregators ([AWS eu-north-1](https://www.doit.com/compute/spot/eu-north-1/m7g.large),
[Azure VMs](https://calculator.holori.com/azure/vm/standard-d2as-v6)), model prices on
[OpenRouter](https://openrouter.ai/models) and in [AI:Pricing](../../src/FilmSearch.Api/appsettings.json). **Check them
in the providers' calculators before buying.**

### 6.1 Servers and managed services

| Building block | AWS | $ / month | Azure | $ / month |
|---|---|---|---|---|
| VM 1–2 vCPU / 2 GB (burstable) | `t4g.small` (2 vCPU) | 12 | `B1ms` (1 vCPU) | 15 |
| VM 2 vCPU / 4 GB (burstable) | `t4g.medium` | 25 | `B2s` | 30 |
| VM 2 vCPU / 8 GB | `m7g.large` | 63 | `D2as v6` | 75 |
| VM 4 vCPU / 8–16 GB | `c7g.xlarge` / `m7g.xlarge` | 113 / 126 | `D4as v6` | 150 |
| VM 8 vCPU / 32 GB | `m7g.2xlarge` | 253 | `D8as v6` | 300 |
| Managed PostgreSQL with pgvector, 2 vCPU / 4–8 GB, one zone | RDS `db.t4g.medium` / `db.m7g.large` | 55 / 135 | Flexible Server `B2ms` / `D2ds v5` | 60 / 140 |
| The same, high availability (standby in a second zone) | Multi-AZ | ×2 | Zone-redundant HA | ×2 |
| Load balancer | ALB | 20 + traffic | Application Gateway v2 / Front Door | 35–180 |
| Disk (SSD) per 100 GB | EBS gp3 | 8 | Premium SSD v2 / Standard SSD | 8–15 |
| Backups and snapshots per 100 GB | S3 / snapshots | 3–5 | Blob / snapshots | 3–5 |
| Egress per TB (first 100 GB free) | | 90 | | 87 |
| CDN per TB | CloudFront (1 TB free) | 0–85 | Front Door | 80–170 |
| Redis 1 GB (step 4+) | ElastiCache `cache.t4g.small` | 25 | Azure Cache for Redis C1 | 40 |

Burstable VMs (`t4g`, `B`) give a baseline of 20–40 % per vCPU and bank credits below it: fine for a demo, a trap
under a steady load (the host slows down, or AWS "unlimited" bills the extra). From step 2 take a fixed-performance
size. AWS Graviton (`*g`) is ARM: the images must then be built for `linux/arm64` too (the release workflow builds
`amd64` only today).

**Traffic.** A visit sends ~0.5 MB from our servers (6 pages of ~20 KB compressed HTML, ~250 KB of JavaScript on the
first page, API answers; posters come from TMDB's CDN). 10 000 users a day ≈ 150 GB a month (free or ~$5);
200 000 ≈ 3 TB (~$270 without a CDN). Static files (`/_next/static`) and cached pages behind a CDN cut both the
traffic bill and the load on the web process.

### 6.2 AI tokens: three tiers of models

Per chat turn the assistant sends ~7 000 input tokens (system prompt, tools, history, search results) and gets ~300
back ([I14](../../evals/reports/2026-11-18_I14_assistant-evaluation.md)). Query understanding of a *new* search query is
~1 500 in / 80 out; repeated queries are cached for a day. Embeddings of queries and of the catalog cost almost
nothing (Qwen3-Embedding-8B $0.01 per million tokens: the whole catalog < $0.01).

| Tier | Examples (OpenRouter) | $ per 1M tokens in / out | Chat turn | New search (QU) |
|---|---|---|---|---|
| **1 Budget** (today's default) | DeepSeek V4.1 Flash, Qwen and GLM "flash" models | 0.04–0.15 / 0.5 | $0.0004 | $0.0001 |
| **2 Mid** | Claude Haiku, GPT "mini" class | ~1 / 5 | $0.0085 | $0.0019 |
| **3 Frontier** | Claude Sonnet, GPT flagship class | ~3 / 15 | $0.026 | $0.0057 |

With §3's mix (0.5 chat turns and 0.44 new searches per user and day):

| Users per day | Tier 1 / month | Tier 2 / month | Tier 3 / month | Tier 3 chat + tier 1 search |
|---|---|---|---|---|
| 100 | $1 | $15 | $46 | $39 |
| 1 000 | $7 | $150 | $460 | $390 |
| 10 000 | $73 | $1 500 | $4 600 | $3 900 |
| 50 000 | $370 | $7 700 | $23 000 | $19 000 |
| 200 000 | $1 500 | $31 000 | $92 000 | $77 000 |

What moves these numbers:

- **The model tier moves them 20–60×; the number of users only linearly.** At tier 1 the AI is a small line next
  to the servers; at tier 3 it is the biggest cost of the shop from 1 000 users a day. The I14 evaluation shows tier 1
  passes 92 % of the scenarios: a better model has to earn its price in the evaluation first.
- **Unit economics.** A rental is $3–5. With a 2.5 % conversion a visit brings ~$0.10, and a tier 3 assistant costs
  ~$0.015 per visit (15 % of the revenue, before the rights holders' share). Keep the AI under ~5 % of revenue: tier 1
  or 2, a mixed setup (a cheap model for query understanding and simple turns, the better one only for long
  conversations), or a smaller share of visits using the chat.
- **Prompt caching** (S11): 5 000 of the 7 000 input tokens are the same in every turn (system prompt, tools).
  Providers that cache them bill cached input at ~10 %: tiers 2–3 get ~50–60 % cheaper.
- **The share of visits that chat.** The model assumes 1 visit in 4 opens the assistant for two turns. If the
  assistant becomes the main way to shop (3–5 turns per visit), multiply the chat part by 6–10.
- **Budgets cap the risk.** `Assistant:MaxTotalTokensPerDay` and the provider key's credit limit turn an unexpected
  bill into a refused turn ([operator handbook](../handbook/operator.md#cost-control)). Set them from this table.

### 6.3 What else costs money

| Item | Cost | When |
|---|---|---|
| **Rights to the movies** | A revenue share of typically 50–70 % to the rights holders or an aggregator | A real store: by far the biggest cost. The demo sells nothing real |
| **Video delivery** (if the store streams) | A multi-DRM service (Widevine, FairPlay, PlayReady) $100s+ a month; video egress ~2–4 GB per movie watched, $20–90 per TB | A real store; FilmSearch stops at the entitlement |
| **TMDB data** | Free for non-commercial use; a commercial product needs a commercial license from TMDB | Before selling for real |
| **Card payments** | Stripe EU cards ~1.5 % + €0.25 (US 2.9 % + $0.30): the fixed fee is ~6–8 % of a $3.99 rental. VAT on digital services in the EU per buyer's country (Stripe Tax ~0.5 %) | Per order |
| Domain and DNS | $10–20 a year; DNS at Cloudflare free, Route 53 / Azure DNS ~$1 a month | Step 1 |
| E-mail (password reset, receipts) | Amazon SES $0.10 per 1 000; Azure Communication Services similar; a free tier elsewhere | When accounts get e-mail |
| Monitoring and logs | Uptime check free; Grafana Cloud free → ~$20–100; CloudWatch / Azure Monitor logs ~$0.50–2.50 per GB ingested (the access log of 50 000 users a day is ~10 GB a month) | Step 1 (uptime), step 2 (metrics, alerts) |
| Protection | Cloudflare free / Pro $25; AWS WAF ~$10 + $0.60 per million requests; Azure Front Door WAF ~$35+ | Step 2, or after the first bot flood |
| A staging copy | ~30 % of production (a small VM, the smallest database) | Step 3 |
| CI | GitHub Actions: free for a public repository | Now |
| People | On-call time, support e-mails, a privacy policy and data processing agreements with the AI provider (GDPR: chat messages go to the model provider), age ratings | From the first real customer: at the small steps the largest real cost |

### 6.4 Total per step

Servers, database, load balancer, CDN and monitoring of §5's steps, without the rights to the movies, payment fees and
people. The AI column is tier 1; add the tier 2 or 3 numbers of §6.2 instead.

| Step (users a day, upper end) | What is in it | AWS | Azure | + AI tier 1 | or tier 2 | or tier 3 |
|---|---|---|---|---|---|---|
| 0 Demo (2 000) | 1 VM 2 vCPU / 4 GB burstable, 30 GB, snapshots, free uptime check | $30 | $35 | $15 | $310 | $920 |
| 1 Small (20 000) | 1 VM 2 vCPU / 8 GB, 60 GB, offsite dumps, Cloudflare free, Grafana Cloud free | $80 | $95 | $150 | $3 100 | $9 200 |
| 2 Growing (50 000) | 1 VM 4 vCPU / 16 GB, 100 GB, CDN for pages, metrics + alerts, a small staging VM | $200 | $230 | $370 | $7 700 | $23 000 |
| 3 Regional (150 000) | App VM 8 vCPU / 32 GB, managed PostgreSQL HA 2 vCPU / 8 GB, CDN + WAF, ~2 TB traffic, logs, staging | $850 | $1 000 | $1 100 | $23 000 | $69 000 |
| 4 HA (300 000) | 3 app VMs 8 vCPU, load balancer, PostgreSQL HA 4 vCPU / 16 GB, Redis, CDN + WAF, ~4.5 TB, logs, staging | $2 200 | $2 700 | $2 200 | $46 000 | $138 000 |

Read across a row: on tier 1 the AI costs about as much as the servers; on tier 2 it is 10–40× the servers, on
tier 3 30–110×. Infrastructure per 1 000 users a day falls from ~$15 (step 0) to ~$4 (steps 1–2), then rises to
~$6–7 again (steps 3–4): high availability is paid for, not load. With one-year reservations the infrastructure
columns drop by a third; on a budget VPS provider steps 0–2 cost $10–60.

## 7. Monitoring: what to react to and what to watch

Three kinds of signals: **alerts** (somebody acts within minutes, day or night), **capacity tickets** (the next step
of §5 is due within weeks: plan it) and the **weekly look** (trends, no action by itself). The metric names are the
app's own ([operator handbook](../handbook/operator.md#metrics-that-matter)) unless marked *(new)*.

### Alerts: act now

| Signal | Threshold | Source | First action |
|---|---|---|---|
| The site does not answer | `GET https://<host>/health` not `Healthy`/`Degraded`, or a page not 200, 3 checks in a row (1 min apart) | External uptime check *(new: a free monitor such as UptimeRobot or Better Stack)* | [Incident playbooks](../handbook/operator.md#incident-playbooks): `docker compose ps`, logs, database down? |
| Errors | 5xx > 2 % of requests for 5 min | Caddy access log (`status`), `http.server.request.duration` by status | Which service: `docker compose logs`; a deploy just now → roll back |
| Slow pages | p95 of page requests > 1 s for 10 min | Caddy log `duration` per path, web traces | Host CPU at 100 %? (§4: the web process is the first to saturate) Crawler burst? (`bots.mjs`) |
| A container restarts | restart count grows, or an OOM kill in `dmesg` | `docker compose ps`, `docker inspect` *(new: a cron script or the host agent)* | Memory limit of §4 too small, or a leak: the service's memory trend |
| Disk | > 90 % | Host *(new)* | `docker image prune -a`, old dumps in `backups/`; the log volumes are capped |
| The assistant is off | `assistant.turns` with `providerUnavailable` > 20 % for 10 min, or any `serviceBudgetExceeded` | Meter `FilmSearch`, Polly `OnCircuitOpened` | OpenRouter status and credit; raise the daily budget only with the owner |
| Payments | `payments.webhooks{result=rejected\|error}` > 0, or orders `pendingPayment` → `expired` > 20 % in an hour | Meter `FilmSearch` | Stripe webhook secret and endpoint ([playbook](../handbook/operator.md#incident-playbooks)) |
| Backups | The last dump older than 26 h, or a dump smaller than half the previous one | `backups/` *(new: a nightly `backup.sh` with a check)* | Run `backup.sh`, copy off the server |
| Certificate | TLS expiry < 14 days | External check | Caddy renews at 30 days: its log says why it could not |

### Capacity tickets: plan the next step

Each one says that a step of §5 is coming. React to the **trend** over two weeks at the busiest hour, not to one
spike.

| Signal | Threshold at the peak hour | Why this number | Step |
|---|---|---|---|
| Host CPU | > 60 % | §4: latency stays flat up to ~70 % and jumps within one doubling of the load | Bigger host, or more `web` replicas if cores are idle |
| CPU of one `web` process | > 70 % of one core | One Node process serves on one core; at 100 % even cached pages queue (§4) | `WEB_REPLICAS` +1 (needs a free core), then a CDN for pages |
| p95 of cached pages | > 300 ms | Should be ~10 ms: queueing in Node, not work | Same as above |
| Memory of a service | > 80 % of its limit, growing | An OOM kill is a hard failure | Raise the limit / the host |
| PostgreSQL connections | > 70 % of `max_connections` (100) | The API and the Worker each have a pool of up to 100 | `Maximum Pool Size` in the connection string, then PgBouncer |
| Database size | > 50 % of the disk, or growing > 5 GB a month | Dumps need the same space again | Disk, retention of conversations (§5) |
| Crawler share | > 30 % of requests, or one bot > 2 requests/s | Bots read uncached pages | `robots.txt` crawl-delay for that bot, a Caddy rate limit by user agent |
| AI cost | > 120 % of the month's plan (§6) | | Cheaper model, tighter budgets, more caching |
| Rate limit refusals | `aspnetcore.rate_limiting.requests{result=rejected}` > 1 % of search or chat calls from distinct IPs | Real users hit the limits (or one IP abuses them) | Raise the limits if the traffic is real |
| Query understanding cache | hit rate < 40 % | Every miss is a model call | Longer cache, more entries |

### The weekly look

Users per day and the peak hour's requests per second (access log), the action mix compared with §3 (pages, searches,
chat turns, orders), p95 of the main routes, AI cost per day and per chat turn, budget refusals, conversion (orders
paid / visits), crawler visits and Search Console (I25). Compare with the previous week and with §3; a change of the
mix (more chat) moves the steps of §5 more than a change of the number of users.

### What the monitoring lacks today

The stack exports traces, metrics and logs over OTLP, but only to the Aspire dashboard, which keeps them in memory
and has **no alerts**. There are no host metrics (CPU, disk, OOM kills), no Node event loop metric and no PostgreSQL
metrics. In order of need:

1. **Before the launch** (step 1): an external uptime check of `/health` and one page (free), a nightly backup with
   a size check, and a cron script on the host that mails disk > 80 % and restarted containers.
2. **Step 2:** a metrics backend with alerts: Grafana Cloud's free tier (10k series, 14 days) or a self-hosted
   Prometheus + Grafana + Alertmanager (~300 MB RAM) fed by an OpenTelemetry Collector (OTLP from the services, the
   host and Docker metrics, `postgres_exporter`), and the alert rules of the tables above.
3. **Step 3+:** logs in the same place (Loki or the provider's), `nodejs.eventloop.delay` from the web app's
   OpenTelemetry runtime instrumentation, slow query log (`log_min_duration_statement = 500ms`).

## 8. Checking the plan

- **Re-run the load tests** after a change that touches every page (a new layout, a new API call on every page, a
  framework upgrade): `deploy/loadtest/run.sh s` and compare with the [report](../../evals/reports/2026-11-26_I28_load-test.md).
  Twenty minutes, no cost.
- **Calibrate on the real server** once the demo is public (I25): `k6` from another machine against the demo with
  rate limits raised for its IP, levels 2, 5, 10, 20 actions/s, at night. The ratio of the real numbers to the
  laptop's replaces the factor 1.5 of §4.
- **Compare the model with reality** every month: users per day and peak requests per second from the access log
  (`bots.mjs --humans` counts requests per client kind), chat turns from `assistant.turns`. Change the assumptions of
  §3 when they are off by more than 2×.

---

**See also:** [Load testing runbook](../runbooks/load-testing.md) · [Operator handbook](../handbook/operator.md) ·
[Deploy runbook](../../deploy/README.md) · [ADR-0012 deployment](../adr/0012-deployment-docker-compose-vps.md) ·
[Roadmap](roadmap.md)
