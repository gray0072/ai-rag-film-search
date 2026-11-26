# Load tests on an emulated small host

> [Docs](../../docs/README.md) › [Deploy](../README.md) › Load tests · [Runbook](../../docs/runbooks/load-testing.md) · [Capacity plan](../../docs/plan/production-capacity.md)

I28: the stack of [compose.yaml](../compose.yaml) on the laptop, squeezed into the CPU and memory of a small VPS, under
a store's traffic from [k6](https://grafana.com/docs/k6/), with an AI stub instead of the provider. How it is built,
how to read the output and the pitfalls: **[load testing runbook](../../docs/runbooks/load-testing.md)**.

```bash
docker compose -f compose.yaml -f compose.build.yaml build   # in deploy/: images of the current code
./run.sh s                                                   # in deploy/loadtest: 2 vCPU / 2 GB, levels 2…160 actions/s
WEB_REPLICAS=2 ./run.sh s 10 20 30 40 60 80                  # own levels, two Next.js processes
./run.sh down                                                # delete the stack and its volumes
```

| File | What |
|---|---|
| [run.sh](run.sh) | Profiles `xs`, `s`, `m`, `l`; start, wait, warm up, step through the levels, sample `docker stats`, summary |
| [compose.loadtest.yaml](compose.loadtest.yaml) | The overlay: shared CPU set, memory limits, rate limits off, the AI stub and k6 |
| [k6/store.js](k6/store.js) | The traffic (page 78 %, search 14 %, chat 6 %, buy 2 %) and the service levels |
| [ai-stub/server.mjs](ai-stub/server.mjs) | OpenAI-compatible stand-in with a cloud provider's latency |
| [summarize.mjs](summarize.mjs) | `results/<profile>/summary.md` from the k6 JSON and the CPU / memory samples |

Results go to `results/` (not committed); the numbers of I28 are in the
[report](../../evals/reports/2026-11-26_I28_load-test.md).
