# Runbook: load testing

> [Docs](../README.md) › Runbooks › Load testing

How the load tests of [I28](../plan/iterations/I28-capacity-load-tests.md) are built, how to repeat them, and how to
read what they print. They answer one question: **how much traffic does one server of a given size hold before the
store gets slow?** The answer feeds the [capacity plan](../plan/production-capacity.md). The numbers themselves are in
the [report](../../evals/reports/2026-11-26_I28_load-test.md); this page only sums them up.

**Contents:** [How it is organized](#how-it-is-organized) · [Repeat it](#repeat-it) · [Read the results](#read-the-results) ·
[Change the test](#change-the-test) · [Pitfalls](#pitfalls) · [Results in short](#results-in-short)

## How it is organized

The production stack of [deploy/compose.yaml](../../deploy/compose.yaml) runs on the laptop, **squeezed into the CPU
and memory of a small VPS**, with two extra containers: an AI stub instead of OpenRouter and the
[k6](https://grafana.com/docs/k6/) load generator. Nothing leaves the machine and nothing costs money.

```mermaid
flowchart LR
    subgraph tools["cores 12–23: outside the emulated host"]
        k6["k6<br/>store.js"]
        stub["ai-stub<br/>OpenAI-compatible,<br/>cloud latency"]
    end
    subgraph host["cores 0…n-1: the emulated host (one shared cpuset, a memory limit per service)"]
        proxy["proxy<br/>Caddy"] --> web["web × WEB_REPLICAS<br/>Next.js"]
        proxy --> api["api"]
        web --> api
        api --> pg[("postgres")]
        worker["worker"] --> pg
    end
    k6 -- "https://localhost<br/>(proxy's network)" --> proxy
    api -- "chat, embeddings" --> stub
    worker -- "embeddings" --> stub
```

| Part | File | What it does |
|---|---|---|
| Overlay | [compose.loadtest.yaml](../../deploy/loadtest/compose.loadtest.yaml) | Adds to `compose.yaml`: the CPU set and memory limits of the profile, PostgreSQL memory settings, rate limits and the service token budget off, the AI stub, k6; the proxy on `127.0.0.1:8443`. Compose project `filmsearch-loadtest`, so it never touches the demo's volumes |
| Runner | [run.sh](../../deploy/loadtest/run.sh) | Picks the profile, starts the stack, waits for `/health` and the embedding index, warms up, runs one k6 level after the other while sampling `docker stats`, stops at saturation, writes the summary |
| Traffic | [k6/store.js](../../deploy/loadtest/k6/store.js) | User actions at a fixed arrival rate, the service levels as thresholds |
| AI stub | [ai-stub/server.mjs](../../deploy/loadtest/ai-stub/server.mjs) | `/v1/models`, `/v1/embeddings` (deterministic vectors), `/v1/chat/completions` (query understanding JSON, a `search_movies` tool call, then a streamed answer) with a provider's latency |
| Summary | [summarize.mjs](../../deploy/loadtest/summarize.mjs) | A Markdown table per profile from the k6 JSON and the CPU / memory samples (replicas added up) |

### Emulating a small host

| What | How | Why this way |
|---|---|---|
| vCPUs | All app services get the **same** `cpuset` (`"0-1"` = 2 vCPU) | They compete for the cores as on one VM. A per-container `cpus` quota would give each service its own share, which a VM does not do |
| RAM | `mem_limit` per service, adding up to the host's RAM minus ~250 MB | A service over its limit is killed, as on a full VM. .NET sizes its GC heap from the limit |
| PostgreSQL | `shared_buffers` 25 %, `effective_cache_size` 75 % of its memory | The usual starting point for a dedicated database |
| AI provider | The stub: first token 700 ms, 60 tokens/s, embeddings 80 ms | The app does all its own AI work (query understanding, embeddings, the agent loop, streaming); the provider's capacity is bought, not run |
| Load generator | k6 and the stub on cores 12–23; k6 in the proxy's network namespace | They do not take CPU from the app; `https://localhost` reaches Caddy with its certificate, as a browser does |
| One client IP | Rate limits off (`RateLimiting__Enabled=false`) | Otherwise the load test measures the limiter |

| Profile | CPU set | postgres | api | worker | web (each) | proxy | Typical VPS |
|---|---|---|---|---|---|---|---|
| `xs` | 1 vCPU | 192 MB | 256 MB | 128 MB | 192 MB | 48 MB | 1 vCPU / 1 GB |
| `s` | 2 vCPU | 384 MB | 512 MB | 192 MB | 448 MB | 64 MB | 2 vCPU / 2 GB |
| `m` | 4 vCPU | 2 GB | 2 GB | 512 MB | 1 GB | 256 MB | 4 vCPU / 8 GB |
| `l` | 8 vCPU | 4 GB | 3 GB | 1 GB | 2 GB | 512 MB | 8 vCPU / 16 GB |

### The traffic

An **open model**: k6 starts actions at a fixed rate (`constant-arrival-rate`) whether or not the store keeps up, as
real users do. A slow store then shows up as growing latency and arrivals k6 could not start
(`dropped_iterations`), not as a test that politely slows down. One action is one click:

| Action | Share | Requests |
|---|---|---|
| page | 78 % | A server-rendered page (movie 50 %, catalog 30 %, genre 20 %; `en` 60 %, `ru` 20 %, `sv` 20 %) plus `/api/auth/me` and `/api/cart`, as the browser does after it. Posters come from the TMDB CDN, not from us |
| search | 14 % | `POST /api/search`, hybrid with query understanding; 60 % repeated queries (cached), 40 % new (two model calls) |
| chat | 6 % | One assistant turn to the end of the SSE stream; a new conversation every third turn |
| buy | 2 % | Cart item → order → checkout session → fake payment |

Each k6 VU is one browser with its own cookies (`noCookiesReset`), so carts and conversations belong to it. Service
levels (thresholds): cached page p95 < 300 ms, any page p95 < 1 s, search p95 < 2.5 s, chat first byte p95 < 1.5 s,
failed actions < 1 %. They match [capacity plan §2](../plan/production-capacity.md#2-service-levels).

## Repeat it

Prerequisites: Docker Desktop, Git Bash (Windows) or bash, Node 24, about 12 free cores (the profiles use 0–7, the
tools 12–23; on a smaller machine edit `LT_TOOL_CPUSET` and the profiles in `run.sh`), mains power.

```bash
# 1. Images of the current code (in deploy/)
docker compose -f compose.yaml -f compose.build.yaml build

# 2. A profile (in deploy/loadtest). Default levels: 2 5 10 20 40 80 160 actions/s, 60 s each
./run.sh s
./run.sh xs 1 2 5 10 20 30 40                 # own levels
WEB_REPLICAS=2 ./run.sh s 10 20 30 40 60 80   # two Next.js processes → results/s-web2
DURATION=120s ./run.sh m                      # longer levels

# 3. The table
cat results/s/summary.md

# 4. Clean up: the stack and its volumes
./run.sh down
```

A profile takes 8–12 minutes: ~1 min start (the first start of the stack also loads the seed and embeds 1000 movies
through the stub, ~1 more minute), 30 s warm-up, then ~70 s per level. `.env.loadtest` with random secrets is created
on the first run (never committed). Results land in `results/<profile>/` (ignored by git): `level-<n>.json` (the k6
summary), `stats-<n>.csv` (`docker stats` every ~2 s), `profile.txt` (limits, date, battery warnings) and `summary.md`.

To compare with an earlier run, keep its `results/` folder or copy its table into a report in `evals/reports/`.

## Read the results

`summary.md` has two tables. The first, per level:

| Column | Meaning | Healthy |
|---|---|---|
| Actions/s, HTTP req/s | Offered load; ~2.5 requests per action | HTTP req/s grows with the actions. If it stops growing, the server is saturated |
| Page p50 / p95, hit p95, miss p95 | Pages; hit = `X-Nextjs-Cache: HIT` (a cached movie page), miss = rendered now | hit p95 ~10–30 ms; when hit p95 approaches miss p95, requests queue in Node |
| Search p95 | ~2.0 s with the stub = two model calls on a new query | Flat until the host is full |
| Chat 1st byte / turn p95 | The stream starts / ends | ~20–50 ms / ~4.2 s with the stub |
| Failed %, Dropped | Failed actions; arrivals k6 could not start in time | 0; a few dropped is k6 warming up VUs, hundreds is saturation |
| Thresholds | The service levels broken at this level | `ok` |

The second gives CPU (average / peak, 100 % = one core, replicas added up) and peak memory per service. **The
capacity of a profile is the last level with `ok`**; the service whose CPU is near its ceiling at the next level is
the bottleneck (one Node process tops out at ~100–130 %; the whole host at 100 % × vCPUs).

Before using a number for planning, divide it by the laptop/cloud factor (1.5 until it is measured on the demo) and
keep headroom: [capacity plan §4](../plan/production-capacity.md#4-what-one-server-holds-measured).

## Change the test

| To | Do |
|---|---|
| Change the mix | `-e MIX_PAGE=… -e MIX_SEARCH=… -e MIX_CHAT=… -e MIX_BUY=…` on the k6 call in `run.sh` (shares of 1) |
| A slower or faster provider | `LT_STUB_TTFT_MS`, `LT_STUB_TOKENS_PER_SEC`, `LT_STUB_EMBED_MS` in the environment of `run.sh` |
| A new host size | A line in the `case` of `run.sh` (CPU set, memory per service, PostgreSQL settings) |
| See why an action failed | `DEBUG=1`: k6 prints the status and the start of the body of every failed action |
| Look inside while it runs | The stack is at https://localhost:8443; `docker stats $(docker ps -q --filter name=filmsearch-loadtest)`; `KEEP=1` leaves it running after the last level; traces with `OTEL_EXPORTER_OTLP_ENDPOINT` in `.env.loadtest` and the `dashboard` profile |
| Test a real server (I25) | k6 alone from another machine: `docker run --rm -v "$PWD/k6:/scripts" grafana/k6:2.4.0 run -e BASE_URL=https://<host> -e RATE=5 /scripts/store.js`, with the rate limits raised for that IP and real AI calls (they cost tokens: lower `MIX_CHAT` and `MIX_SEARCH`), at night, low levels only |

## Pitfalls

- **Battery power** throttles the laptop's CPU: the numbers of that level are worthless. `run.sh` warns in its output
  and in `profile.txt`; repeat the profile.
- **Do not build or run tests on the host during a run**: Docker Desktop's VM shares the host's cores with Windows.
- **Git Bash path conversion** turns `/scripts/store.js` into a Windows path; `run.sh` sets `MSYS_NO_PATHCONV=1` for
  the docker calls only (Node needs Windows paths).
- k6 clears cookies after each iteration unless `noCookiesReset` is set: the second turn of a conversation then
  answers 404 (another owner).
- The first level of a fresh stack renders movie pages for the first time; the warm-up covers part of it. The ISR cache
  and the database buffers start cold for every profile (the containers are recreated).

## Results in short

On the laptop (before the ÷ 1.5 of the plan), the last level that met every service level:

| Host | 1 web process | More web processes |
|---|---|---|
| 1 vCPU / 1 GB | 10 actions/s | — |
| 2 vCPU / 2 GB | 20 | 40 (2 processes) |
| 4 vCPU / 8 GB | 60 | 80 (3) |
| 8 vCPU / 16 GB | — | 160 (4) |

The Next.js server is the first bottleneck on every size; the API, PostgreSQL and the AI path were far from their
limits; past the limit latency jumps within one step instead of degrading slowly. Details, per-service CPU and memory,
and the limits of the method: [report](../../evals/reports/2026-11-26_I28_load-test.md). What it means for the
launch and for growth: [capacity plan](../plan/production-capacity.md).

---

**See also:** [Capacity plan](../plan/production-capacity.md) · [Observability runbook](observability.md) ·
[Deploy runbook](../../deploy/README.md) · [Operator handbook](../handbook/operator.md)
