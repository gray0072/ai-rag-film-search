// Crawler visits from Caddy's JSON access log (I25, spec 11 §10): requests per bot, per kind of page and per language,
// with status codes. Node 24, no packages.
//
//   docker compose cp proxy:/var/log/caddy ./access-logs          # on the server, in the deploy folder
//   node tools/seo-audit/bots.mjs access-logs --since 2026-12-01 --out evals/reports/<date>_I25_crawlers.md
//   docker compose logs --no-log-prefix proxy | node tools/seo-audit/bots.mjs -
//
// Inputs: files (`.log`, rolled `.log.gz`), folders (every such file in them) or `-` (stdin). Options: --since and
// --until (dates, UTC, inclusive), --out <file> (also write the Markdown), --humans (add a row for browsers and other
// clients). Bots are recognized by their user agent, which anyone can fake; a real Googlebot or Bingbot is confirmed by
// a reverse DNS lookup of its IP (not done here).

import { createReadStream, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

// Order matters: the first match wins (Googlebot-Image before Googlebot, ChatGPT-User before GPTBot).
const BOTS = [
  ["Googlebot (images)", "search", /Googlebot-Image/i],
  ["Google other", "search", /Google-InspectionTool|GoogleOther|Storebot-Google|AdsBot-Google|Mediapartners-Google/i],
  ["Googlebot", "search", /Googlebot/i],
  ["Bingbot", "search", /bingbot|BingPreview|AdIdxBot/i],
  ["YandexBot", "search", /YandexBot|YandexImages|YandexMobileBot/i],
  ["DuckDuckBot", "search", /DuckDuckBot|DuckAssistBot/i],
  ["Applebot", "search", /Applebot/i],
  ["ChatGPT (user fetch)", "ai", /ChatGPT-User/i],
  ["OAI-SearchBot", "ai", /OAI-SearchBot/i],
  ["GPTBot", "ai", /GPTBot/i],
  ["Claude (user fetch)", "ai", /Claude-User/i],
  ["Claude-SearchBot", "ai", /Claude-SearchBot/i],
  ["ClaudeBot", "ai", /ClaudeBot|anthropic-ai/i],
  ["Perplexity (user fetch)", "ai", /Perplexity-User/i],
  ["PerplexityBot", "ai", /PerplexityBot/i],
  ["Meta AI", "ai", /meta-externalagent|meta-externalfetcher/i],
  ["CCBot (Common Crawl)", "ai", /CCBot/i],
  ["Bytespider", "ai", /Bytespider/i],
  ["Amazonbot", "ai", /Amazonbot/i],
  ["Facebook preview", "social", /facebookexternalhit|facebookcatalog/i],
  ["Twitter/X preview", "social", /Twitterbot/i],
  ["LinkedIn preview", "social", /LinkedInBot/i],
  ["Slack preview", "social", /Slackbot/i],
  ["Telegram preview", "social", /TelegramBot/i],
  ["WhatsApp preview", "social", /WhatsApp/i],
  ["Discord preview", "social", /Discordbot/i],
  ["SEO tools", "seo", /AhrefsBot|SemrushBot|MJ12bot|DotBot|DataForSeoBot|serpstatbot|BLEXBot/i],
  ["Other bots", "other", /bot\b|crawler|spider|crawl|slurp|fetch|python-requests|curl\/|wget|Go-http-client|okhttp|axios|node-fetch|headless/i],
];
const KINDS = ["catalog", "movie", "genre", "search", "robots", "sitemap", "asset", "static", "api", "other"];
const LOCALES = ["en", "ru", "sv"];

function parseArgs(argv) {
  const args = { inputs: [], since: null, until: null, out: null, humans: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--since") args.since = Date.parse(`${argv[++i]}T00:00:00Z`);
    else if (a === "--until") args.until = Date.parse(`${argv[++i]}T23:59:59.999Z`);
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--humans") args.humans = true;
    else if (a === "--help" || a === "-h") args.help = true;
    else args.inputs.push(a);
  }
  return args;
}

function classifyAgent(userAgent) {
  for (const [name, group, pattern] of BOTS) if (pattern.test(userAgent)) return { name, group };
  return { name: "Browsers and other clients", group: "human" };
}

function classifyPath(uri) {
  const path = uri.split("?")[0];
  const match = /^\/(ru|sv)(?=\/|$)/.exec(path);
  const locale = match ? match[1] : "en";
  const rest = match ? path.slice(match[0].length) || "/" : path;
  let kind = "other";
  if (path === "/robots.txt") kind = "robots";
  else if (path === "/sitemap.xml" || path.startsWith("/sitemaps/")) kind = "sitemap";
  else if (path.startsWith("/api/") || path === "/health" || path === "/alive" || path.startsWith("/fake-checkout")) kind = "api";
  else if (path.startsWith("/_next/")) kind = "static";
  else if (/\.(png|jpe?g|svg|ico|webp|gif|txt|xml|json|webmanifest)$/i.test(path)) kind = "asset";
  else if (rest === "/") kind = "catalog";
  else if (rest.startsWith("/movies/")) kind = "movie";
  else if (rest.startsWith("/genres/")) kind = "genre";
  else if (rest === "/search") kind = "search";
  return { kind, locale };
}

function* expand(inputs) {
  for (const input of inputs) {
    if (input === "-") {
      yield "-";
      continue;
    }
    if (statSync(input).isDirectory()) {
      for (const file of readdirSync(input).sort()) {
        if (/\.log(\.gz)?$/.test(file)) yield join(input, file);
      }
    } else yield input;
  }
}

function lines(input) {
  let stream = input === "-" ? process.stdin : createReadStream(input);
  if (input.endsWith(".gz")) stream = stream.pipe(createGunzip());
  return createInterface({ input: stream, crlfDelay: Infinity });
}

function newTotals() {
  return { bots: new Map(), first: Infinity, last: -Infinity, lines: 0, requests: 0 };
}

function addLine(totals, line, { since = null, until = null } = {}) {
  totals.lines++;
  const start = line.indexOf("{");
  if (start < 0) return;
  let entry;
  try {
    entry = JSON.parse(line.slice(start));
  } catch {
    return;
  }
  if (!entry.request || typeof entry.status !== "number") return;
  const ts = entry.ts * 1000;
  if ((since && ts < since) || (until && ts > until)) return;
  totals.requests++;
  totals.first = Math.min(totals.first, ts);
  totals.last = Math.max(totals.last, ts);
  const userAgent = entry.request.headers?.["User-Agent"]?.[0] ?? "";
  const { name, group } = classifyAgent(userAgent);
  const { kind, locale } = classifyPath(entry.request.uri ?? "/");
  let bot = totals.bots.get(name);
  if (!bot) {
    bot = { name, group, requests: 0, urls: new Set(), status: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 }, kinds: {}, locales: {} };
    totals.bots.set(name, bot);
  }
  bot.requests++;
  bot.urls.add(entry.request.uri);
  bot.status[`${Math.floor(entry.status / 100)}xx`] = (bot.status[`${Math.floor(entry.status / 100)}xx`] ?? 0) + 1;
  bot.kinds[kind] = (bot.kinds[kind] ?? 0) + 1;
  if (["catalog", "movie", "genre", "search"].includes(kind)) bot.locales[locale] = (bot.locales[locale] ?? 0) + 1;
}

function report(totals, { humans = false } = {}) {
  const day = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "–");
  const rows = [...totals.bots.values()]
    .filter((b) => humans || b.group !== "human")
    .sort((a, b) => b.requests - a.requests);
  const out = [
    `Period: ${day(totals.first)} – ${day(totals.last)} UTC · ${totals.requests} requests in the log` +
      (humans ? "" : ` · bots: ${rows.reduce((s, b) => s + b.requests, 0)}`),
    "",
    "| Bot | Kind | Requests | Unique URLs | 2xx | 3xx | 4xx | 5xx | Pages en / ru / sv |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const b of rows) {
    out.push(
      `| ${b.name} | ${b.group} | ${b.requests} | ${b.urls.size} | ${b.status["2xx"]} | ${b.status["3xx"]} | ${b.status["4xx"]} | ${b.status["5xx"]} | ${LOCALES.map((l) => b.locales[l] ?? 0).join(" / ")} |`,
    );
  }
  if (rows.length === 0) out.push("| (no bot requests) | | 0 | 0 | 0 | 0 | 0 | 0 | 0 / 0 / 0 |");
  out.push("", "Requests per kind of URL:", "", `| Bot | ${KINDS.join(" | ")} |`, `|---|${KINDS.map(() => "---").join("|")}|`);
  for (const b of rows) out.push(`| ${b.name} | ${KINDS.map((k) => b.kinds[k] ?? 0).join(" | ")} |`);
  return out.join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.inputs.length === 0) {
    console.log("usage: node tools/seo-audit/bots.mjs <file|folder|-> … [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--out file.md] [--humans]");
    process.exit(args.help ? 0 : 2);
  }
  const totals = newTotals();
  for (const input of expand(args.inputs)) {
    for await (const line of lines(input)) addLine(totals, line, args);
  }
  const markdown = report(totals, args);
  console.log(markdown);
  if (args.out) writeFileSync(args.out, `# Crawler visits\n\n${markdown}\n`);
}

await main();
