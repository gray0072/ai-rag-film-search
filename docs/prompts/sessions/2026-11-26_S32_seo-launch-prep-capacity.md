# Session S32 — 2026-11-26 — SEO launch preparation (local), capacity plan and load tests

> [Docs](../../README.md) › [Prompt history](../README.md) › S32 · ← [S31](2026-11-24_S31_seo-features.md) · [I25 plan](../../plan/iterations/I25-seo-launch-measurement.md) · [I28 plan](../../plan/iterations/I28-capacity-load-tests.md)

- **Iteration:** I25 (local part), I28 (capacity plan and load tests)
- **Agent:** Claude Code (VS Code)
- **Outcome:** No deployment (owner). I25 local part: `bots.mjs` (crawler visits from the Caddy log), the access log in
  the volume `caddy-logs`, `audit.mjs --expect-noindex`, the launch day checklist, fixed answer-engine questions, the
  IndexNow decision; I25 stays in progress until the public demo. I28 done: load tests on emulated hosts
  (`deploy/loadtest`: shared cpuset + memory limits, AI stub, k6), runs xs / s / m / l (holds 10 / 20–40 / 60–80 / 160
  actions/s on the laptop; the Next.js process is the first bottleneck), `WEB_REPLICAS` with Caddy `dynamic a` and
  revalidation of every replica, Docker log rotation, the production capacity plan (traffic model, steps of growth,
  AWS / Azure and three AI tiers of cost, other costs, alerts and capacity signals), the load testing runbook, the
  report. Tests: 579 .NET. Committed, not pushed.

---

## Prompt 1

English:

```text
Let's do it, and commit. We will not deploy anywhere; do what we can without a deployment, locally only.
At the end I also want a document with a production plan: the expected number of users and whether the application
will hold it. How many and which resources are needed for different numbers of users, from the minimum in steps up to
the maximum realistic one. Make a plan of which actions will be needed as the load grows, and how the running cost
will grow.
Define the criteria that need a reaction, and which ones to look at in general when monitoring.
Can we test locally somehow with limited resources, to emulate weak instances? Come up with something yourself.
```

Original (ru):

```text
делаем и коммит. деплоить никуда не будем, делаем что можем без деплоя, только локально.
еще в конце я хочу иметь документ с планом на прод - ожидаемое количество пользователей и выдержит ли его приложение. сколько и каких ресурсов потребуется для разного количества пользователей, от минимального шагами до максимального реалистичного. сделай план какие действия будут требоваться при росте нагрузки, как будет расти цена содержания.
определи критерии на которые надо реагировать и на какие в целом смотреть при мониторинге.
можно локально тестировать как-то с ограничением ресурсов, чтобы эмулировать слабые инстансы, придумай сам.
```

## Prompt 2

English:

```text
Also estimate in the document how much running it will cost at different loads: Azure or AWS servers, tokens on models
of 2–3 tiers, and think up what else needs to go in there.
```

Original (ru):

```text
оцени еще в документе сколько будет стоить содержание на разных нагрузках: серверы azure или aws, токены на моделях 2-3 уровней и придумай что еще туда надо
```

## Prompt 3

English:

```text
I unplugged the power for a minute; redo the last profile, L.
```

Original (ru):

```text
я отключал питание на минуту, переделай последний профиль L
```

## Prompt 4

English:

```text
Also make a document about load testing: how it is organized and how to repeat it. Results can be brief, just without
duplication.
```

Original (ru):

```text
сделай еще документ по нагрузочному тестированию, как организовано и как повторить. можно кратко результаты, только без дублирования
```
