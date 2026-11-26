// Summary of one profile's load test (I28): a Markdown table from results/<profile>/level-*.json (k6) and
// stats-*.csv (docker stats). Node 24, no packages.
//   node summarize.mjs results/s

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node summarize.mjs <results/profile>");
  process.exit(2);
}

const value = (metrics, name, stat) => metrics[name]?.values?.[stat];
const ms = (x) => (Number.isFinite(x) ? String(Math.round(x)) : "–");
const pct = (x) => (Number.isFinite(x) ? (x * 100).toFixed(1) : "–");

function parseMemory(text) {
  const match = /([\d.]+)\s*([KMG]i?B|B)/.exec(text ?? "");
  if (!match) return NaN;
  const unit = { B: 1 / 1048576, KiB: 1 / 1024, KB: 1 / 1024, MiB: 1, MB: 1, GiB: 1024, GB: 1024 }[match[2]];
  return Number(match[1]) * unit;
}

function readStats(file) {
  const services = {};
  if (!existsSync(file)) return services;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/).slice(1)) {
    const [time, name, cpu, memory] = line.split(",");
    if (!name) continue;
    // Replicas (web-1, web-2, …) are one service: their CPU and memory add up per sample.
    const service = name.replace(/^filmsearch-loadtest-/, "").replace(/-\d+$/, "");
    const s = (services[service] ??= new Map());
    const sample = s.get(time) ?? { cpu: 0, mem: 0 };
    sample.cpu += Number.parseFloat(cpu);
    sample.mem += parseMemory(memory);
    s.set(time, sample);
  }
  const result = {};
  for (const [service, samples] of Object.entries(services)) {
    const cpu = [...samples.values()].map((x) => x.cpu).filter(Number.isFinite);
    const mem = [...samples.values()].map((x) => x.mem).filter(Number.isFinite);
    result[service] = {
      cpuAvg: cpu.length ? cpu.reduce((a, b) => a + b, 0) / cpu.length : NaN,
      cpuMax: cpu.length ? Math.max(...cpu) : NaN,
      memMax: mem.length ? Math.max(...mem) : NaN,
    };
  }
  return result;
}

const levels = readdirSync(dir)
  .map((file) => /^level-(\d+)\.json$/.exec(file))
  .filter(Boolean)
  .map((match) => Number(match[1]))
  .sort((a, b) => a - b);

const profile = existsSync(join(dir, "profile.txt")) ? readFileSync(join(dir, "profile.txt"), "utf8").trim() : dir;
const lines = [
  `### ${profile}`,
  "",
  "| Actions/s | HTTP req/s | Page p50 / p95 | Page hit p95 | Page miss p95 | Search p95 | Chat 1st byte p95 | Chat turn p95 | Buy p95 | Failed % | Dropped | Thresholds |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|",
];
const resources = [];
const services = ["api", "web", "postgres", "proxy", "worker"];

for (const level of levels) {
  const result = JSON.parse(readFileSync(join(dir, `level-${level}.json`), "utf8"));
  const m = result.metrics;
  const failedThresholds = Object.entries(result.thresholds ?? {})
    .filter(([, checks]) => Object.values(checks).some((c) => c.ok === false))
    .map(([name]) => name.replace("page_duration", "page").replace("_duration", ""));
  lines.push(
    [
      level,
      (value(m, "http_reqs", "rate") ?? NaN).toFixed(1),
      `${ms(value(m, "page_duration", "med"))} / ${ms(value(m, "page_duration", "p(95)"))}`,
      ms(value(m, "page_duration{cache:hit}", "p(95)")),
      ms(value(m, "page_duration{cache:miss}", "p(95)")),
      ms(value(m, "search_duration", "p(95)")),
      ms(value(m, "chat_first_byte", "p(95)")),
      ms(value(m, "chat_turn_duration", "p(95)")),
      ms(value(m, "buy_duration", "p(95)")),
      pct(value(m, "action_failed", "rate")),
      value(m, "dropped_iterations", "count") ?? 0,
      failedThresholds.length ? failedThresholds.join(", ") : "ok",
    ].join(" | ").replace(/^/, "| ").replace(/$/, " |"),
  );
  const stats = readStats(join(dir, `stats-${level}.csv`));
  resources.push(
    "| " +
      [
        level,
        ...services.map((s) =>
          stats[s] ? `${Math.round(stats[s].cpuAvg)} / ${Math.round(stats[s].cpuMax)} % · ${Math.round(stats[s].memMax)} MiB` : "–",
        ),
      ].join(" | ") +
      " |",
  );
}

lines.push("", "CPU average / peak (100 % = one core) and peak memory per service:", "");
lines.push(`| Actions/s | ${services.join(" | ")} |`, `|---|${services.map(() => "---").join("|")}|`, ...resources);
console.log(lines.join("\n"));
