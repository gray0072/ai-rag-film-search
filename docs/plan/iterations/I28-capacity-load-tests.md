# I28 — Capacity plan and load tests on emulated small hosts

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I28 · ← [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | done |
| **Depends on** | I20 (the compose stack), I24 (the server-rendered pages) |
| **Parallel with** | I25 (waits for the public demo), I26, I27 |
| **Spec** | [10 Operations](../../spec/10-ops-security.md), [11 SEO §9 Performance](../../spec/11-seo.md#9-performance) |
| **Requirements** | NFR-3 (performance), NFR-4 (observability), NFR-5 (cost) |

## Goal
A production plan with numbers: how many users the demo server holds, which server (and later which architecture)
each step of growth needs, what each step costs per month, which actions growth requires, and which signals of the
monitoring call for them. The numbers come from load tests on the laptop with the stack squeezed into the CPU and
memory of small VPS sizes, without a deployment.

## You will learn
Load testing with an open model (arrival rate, not a fixed number of users); emulating a small VM with Docker (a
shared `cpuset`, memory limits); finding the bottleneck of each service (Node's single thread, the .NET thread pool,
PostgreSQL connections); turning requests per second into users per day; capacity planning with service levels and
cost per user; which metrics are leading indicators and which are symptoms.

## Tasks
- [x] Prompt log (S32), status here and in the roadmap.
- [x] AI stub (`deploy/loadtest/ai-stub`): an OpenAI-compatible server with a cloud provider's latency, so a load test
  runs the whole AI path without a model and without cost.
- [x] k6 scenario (`deploy/loadtest/k6/store.js`): page views, search, chat turns and purchases at a fixed arrival
  rate, in the mix of a store's traffic; service levels as thresholds.
- [x] Compose overlay and runner (`compose.loadtest.yaml`, `run.sh`, `summarize.mjs`): profiles `xs`, `s`, `m`, `l`
  (1 / 2 / 4 / 8 vCPU), one level after the other until saturation, `docker stats` per level.
- [x] Runs on every profile; the report `evals/reports/2026-11-26_I28_load-test.md` (what breaks first on each size).
- [x] Capacity plan `docs/plan/production-capacity.md`: users → load, sizes and steps, actions per step, cost per
  step, monitoring criteria (alerts and the regular look).
- [x] Production hygiene found on the way: Docker log rotation for every service, Caddy access log in a volume.
- [x] Scaling the web app: `WEB_REPLICAS`, Caddy `dynamic a` upstreams with `least_conn`, revalidation of every replica
  (`Web:RevalidateEveryAddress`).
- [x] Load testing runbook `docs/runbooks/load-testing.md`: how it is organized, how to repeat it, results in short.
- [x] Docs: operator handbook (capacity and alerts), deploy README (server size), docs hub, roadmap, spec 10.

## Out of scope
- Load testing the AI provider (bought capacity; its limits and prices are in the plan).
- Changing the architecture (Redis, a CDN, several hosts): the plan says when; each is its own iteration when needed.
- Testing a real VPS (needs the public demo, I25).

## Acceptance criteria
- [x] `./run.sh <profile>` runs without manual steps on a machine with Docker and the built images.
- [x] The report has the saturation point and the first bottleneck of each profile.
- [x] The capacity plan answers: users per server size, the steps of growth with their actions and monthly cost, the
  alert criteria and the metrics to watch.
- [x] Build, format and all tests pass locally.

## Result

Done in one session ([S32](../../prompts/sessions/2026-11-26_S32_seo-launch-prep-capacity.md), 2026-11-26), next to
the local part of I25. Deliverables: [capacity plan](../production-capacity.md),
[report](../../../evals/reports/2026-11-26_I28_load-test.md), [runbook](../../runbooks/load-testing.md).

**What was done**
- `deploy/loadtest`: the overlay (one shared `cpuset` for every app service, memory limits per service, PostgreSQL
  memory settings, rate limits and the service token budget off, proxy on `127.0.0.1:8443`, project
  `filmsearch-loadtest`), the AI stub (Node, no packages: models, deterministic embeddings, query understanding JSON,
  a `search_movies` call and a streamed answer, with a provider's latency), the k6 script (open model, four actions in
  a store's mix, service levels as thresholds), `run.sh` (profiles, health and index waits, warm-up, levels until
  saturation, `docker stats` sampling, a battery warning), `summarize.mjs`.
- Runs: `xs`, `s`, `s` with 2 web processes, `m`, `m` with 3, `l` with 4 (repeated: the first run had a minute on
  battery power). Holds (actions/s on the laptop): 10 · 20 · 40 · 60 · 80 · 160.
- Acted on the findings: `WEB_REPLICAS` in compose (`deploy.replicas`); Caddy balances over every replica
  (`dynamic a`, `least_conn`); `WebRevalidationNotifier` calls every address of the web host when
  `Web:RevalidateEveryAddress` is true (compose: true; each replica has its own page cache), with unit tests; Docker
  log rotation for every service; the Caddy access log file in the volume `caddy-logs` (I25 needs it too).
- The capacity plan: service levels, a traffic model (users per day / 1 900 = peak actions per second), measured
  capacity with a laptop factor of 1.5 and 40 % headroom, five steps of growth with actions and triggers, cost on AWS
  and Azure, AI cost on three model tiers, other costs (movie rights, payments, TMDB license, monitoring, people),
  alerts, capacity signals and what today's monitoring lacks.
- Tests: 579 .NET (3 new: revalidation of every address, a name that does not resolve, the setting off). The web app
  did not change.

**Findings**: the Next.js process is the first bottleneck on every size (~2.5 % of a core per action/s, cached pages
included); the API, PostgreSQL and the AI path were far from their limits; the cliff is one ×1.5 step wide with almost
no errors (alert on latency); per-replica page caches give only 50–70 % hits on movie pages; on 1 GB the web process
sits at its memory limit; Caddy needs ≥ 128 MB when requests pile up; catalog and genre pages are rendered on every
request (`private, no-store`).

**Deviations**: the plan had no scaling work; `WEB_REPLICAS`, the Caddy upstreams and the revalidation fan-out were
added because the first runs showed the single Node process as the limit. The load testing runbook was added at the
owner's request (prompt 4); the loadtest README is a short pointer to it.

**Decisions**: k6 (`grafana/k6:2.4.0` image, tests only, no package in the solution) as the load generator: an open
arrival-rate model, thresholds and a JSON summary out of the box. A stub instead of a real provider (no cost; the
provider is bought capacity). Emulation by a shared `cpuset` rather than per-container CPU quotas (a VM's services
share its cores).

**Follow-ups**: calibrate the laptop factor on the public demo (I25); make catalog and genre pages cacheable; a CDN
rule for movie pages; a shared Next.js cache handler before more than one app host; the monitoring of capacity plan §7
(uptime check and backups before the launch, a metrics backend with alerts at step 1); `Maximum Pool Size` in the
connection string; multi-arch images if the demo goes to ARM (Graviton).

**New packages**: none (k6 and `node:24-alpine` run as pinned images in the overlay).
