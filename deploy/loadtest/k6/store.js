// Load test of the store (I28, deploy/loadtest/README.md): user actions at a fixed arrival rate, in the mix of a
// store's traffic. One run = one load level; run.sh steps through the levels.
//
//   k6 run -e RATE=20 -e DURATION=60s -e LEVEL=20 /scripts/store.js
//
// RATE is user actions per second. An action is what one click costs the server:
//   page   (MIX_PAGE, 78 %)   a server-rendered page (movie 50 %, catalog 30 %, genre 20 %; en / ru / sv) and the two
//                             API calls the browser makes after it (GET /api/auth/me, GET /api/cart)
//   search (MIX_SEARCH, 14 %) POST /api/search, hybrid with query understanding (60 % repeated queries, 40 % new ones)
//   chat   (MIX_CHAT, 6 %)    one assistant turn (SSE to the end; a new conversation every third turn): two model
//                             calls through the AI stub and a hybrid search in between
//   buy    (MIX_BUY, 2 %)     cart item → order → checkout session → fake payment
// Posters are not loaded: the browser takes them from the TMDB CDN, not from our server.

import http from "k6/http";
import { check } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";
import exec from "k6/execution";

const BASE = __ENV.BASE_URL || "https://localhost";
const RATE = Number(__ENV.RATE || 10);
const DURATION = __ENV.DURATION || "60s";
const LEVEL = __ENV.LEVEL || String(RATE);
const OUT = __ENV.OUT || "";

const MIX = {
  page: Number(__ENV.MIX_PAGE || 0.78),
  search: Number(__ENV.MIX_SEARCH || 0.14),
  chat: Number(__ENV.MIX_CHAT || 0.06),
  buy: Number(__ENV.MIX_BUY || 0.02),
};

const pageDuration = new Trend("page_duration", true);
const searchDuration = new Trend("search_duration", true);
const chatDuration = new Trend("chat_turn_duration", true);
const chatFirstByte = new Trend("chat_first_byte", true);
const buyDuration = new Trend("buy_duration", true);
const actionFailed = new Rate("action_failed");
const pagesByCache = new Counter("pages_by_cache");

function scenario(name, share, maxVUs) {
  // Arrivals per minute keep fractional rates exact (RATE 2 × 2 % = 2.4 buys a minute).
  const perMinute = Math.round(RATE * share * 60);
  if (perMinute < 1) return null;
  return {
    executor: "constant-arrival-rate",
    exec: name,
    rate: perMinute,
    timeUnit: "1m",
    duration: DURATION,
    preAllocatedVUs: Math.min(maxVUs, Math.max(2, Math.ceil(RATE * share * 2))),
    maxVUs,
  };
}

const scenarios = {};
for (const [name, share, maxVUs] of [
  ["page", MIX.page, 600],
  ["search", MIX.search, 300],
  ["chat", MIX.chat, 600],
  ["buy", MIX.buy, 100],
]) {
  const value = scenario(name, share, maxVUs);
  if (value) scenarios[name] = value;
}

export const options = {
  scenarios,
  insecureSkipTLSVerify: true,
  // A VU is one browser: it keeps its owner cookie (conversations, cart) across iterations.
  noCookiesReset: true,
  discardResponseBodies: false,
  summaryTrendStats: ["count", "avg", "med", "p(90)", "p(95)", "p(99)", "max"],
  // Thresholds are the service levels of the capacity plan (docs/plan/production-capacity.md §2). They mark the
  // level as failed; run.sh keeps stepping and the report shows where they broke.
  thresholds: {
    "page_duration{cache:hit}": ["p(95)<300"],
    // Without a limit of their own: k6 computes the numbers of a tagged series only when it has a threshold.
    "page_duration{cache:miss}": ["p(95)<60000"],
    "page_duration{cache:stale}": ["p(95)<60000"],
    "page_duration{cache:none}": ["p(95)<60000"],
    "page_duration{kind:movie}": ["p(95)<60000"],
    "page_duration{kind:catalog}": ["p(95)<60000"],
    "page_duration{kind:genre}": ["p(95)<60000"],
    page_duration: ["p(95)<1000"],
    search_duration: ["p(95)<2500"],
    chat_first_byte: ["p(95)<1500"],
    action_failed: ["rate<0.01"],
  },
};

const LOCALES = [
  ["", "en", 0.6],
  ["/ru", "ru", 0.2],
  ["/sv", "sv", 0.2],
];
const QUERIES = [
  "space adventure", "feel-good comedy for the weekend", "dark crime thriller", "movies like Inception",
  "romantic drama in Paris", "animated movie for kids", "war movie based on a true story", "time travel",
  "heist movie", "horror in a haunted house", "superhero origin story", "sad movie that makes you cry",
  "space exploration documentary style", "road trip with friends", "courtroom drama", "high school comedy",
  "fantasy quest with dragons", "detective mystery", "survival in the wilderness", "post-apocalyptic world",
  "космос и путешествия", "комедия на вечер", "фильм про войну", "детектив", "мультфильм для детей",
  "romantisk komedi", "skräckfilm", "film om rymden", "deckare", "familjefilm",
];
const WORDS = [
  "robot", "ocean", "revenge", "family", "music", "dragon", "prison", "island", "vampire", "spy", "boxing", "train",
  "winter", "desert", "alien", "wedding", "pirate", "zombie", "chess", "journalist", "hacker", "volcano", "circus",
  "samurai", "detective", "dinosaur", "submarine", "orphan", "magic", "election", "cowboy", "ghost", "astronaut",
  "painter", "lawyer", "storm", "jungle", "mafia", "queen", "dancer",
];

const pick = (items) => items[Math.floor(Math.random() * items.length)];
function pickWeighted(items) {
  let r = Math.random();
  for (const item of items) {
    r -= item[item.length - 1];
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}
const uuid = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });

export function setup() {
  const movies = [];
  for (let page = 1; page <= 20; page++) {
    const res = http.get(`${BASE}/api/movies?page=${page}&pageSize=50`, { tags: { name: "setup" } });
    if (res.status !== 200) break;
    const body = res.json();
    for (const m of body.items) {
      const offer = (m.offers || []).find((o) => o.type === "buy") || (m.offers || [])[0];
      movies.push({ id: m.id, slug: m.slug, offerType: offer ? offer.type : "buy" });
    }
    if (body.items.length < 50) break;
  }
  const genres = (http.get(`${BASE}/api/genres`).json() || []).map((g) => g.slug);
  if (movies.length === 0 || genres.length === 0) throw new Error(`setup: ${movies.length} movies, ${genres.length} genres`);
  return { movies, genres };
}

// DEBUG=1 prints every failed action (status and the start of the body).
function explain(ok, what, res) {
  if (!ok && __ENV.DEBUG) console.warn(`${what}: ${res.status} ${res.request.url} ${String(res.body).slice(0, 200)}`);
  return ok;
}

function record(ok, trend, duration, tags) {
  trend.add(duration, tags);
  actionFailed.add(!ok, tags);
}

export function page(data) {
  const [prefix, locale] = pickWeighted(LOCALES);
  const r = Math.random();
  let path;
  let kind;
  if (r < 0.5) {
    kind = "movie";
    path = `${prefix}/movies/${pick(data.movies).slug}`;
  } else if (r < 0.8) {
    kind = "catalog";
    const n = Math.random() < 0.6 ? 1 : 2 + Math.floor(Math.random() * 4);
    path = n === 1 ? prefix || "/" : `${prefix}/?page=${n}`;
  } else {
    kind = "genre";
    path = `${prefix}/genres/${pick(data.genres)}`;
  }
  const headers = { "Accept-Language": locale };
  const res = http.get(`${BASE}${path}`, { headers, tags: { name: kind } });
  const cache = (res.headers["X-Nextjs-Cache"] || "none").toLowerCase();
  pagesByCache.add(1, { cache, kind });
  const browser = http.batch([
    ["GET", `${BASE}/api/auth/me`, null, { headers, tags: { name: "api_me" } }],
    ["GET", `${BASE}/api/cart`, null, { headers, tags: { name: "api_cart" } }],
  ]);
  const ok =
    explain(check(res, { "page 200": (x) => x.status === 200 }), "page", res) &&
    browser.every((x) => explain(x.status === 200, "browser api", x));
  record(ok, pageDuration, res.timings.duration, { kind, cache });
}

export function search() {
  const query = Math.random() < 0.6 ? pick(QUERIES) : `${pick(WORDS)} ${pick(WORDS)} ${Math.floor(Math.random() * 1000)}`;
  const [, locale] = pickWeighted(LOCALES);
  const res = http.post(
    `${BASE}/api/search`,
    JSON.stringify({ query, mode: "hybrid", understand: true, page: 1, pageSize: 20 }),
    { headers: { "Content-Type": "application/json", "Accept-Language": locale }, tags: { name: "search" } },
  );
  const ok = explain(check(res, { "search 200": (x) => x.status === 200 }), "search", res);
  record(ok, searchDuration, res.timings.duration, {});
}

const conversations = {};

export function chat() {
  const vu = exec.vu.idInTest;
  let state = conversations[vu];
  if (!state || state.turns >= 3) {
    const created = http.post(`${BASE}/api/chat/conversations`, JSON.stringify({ locale: "en" }), {
      headers: { "Content-Type": "application/json" },
      tags: { name: "chat_new" },
    });
    if (!explain(created.status === 201 || created.status === 200, "chat new", created)) {
      actionFailed.add(true, {});
      return;
    }
    state = { id: created.json().id, turns: 0 };
    conversations[vu] = state;
  }
  state.turns++;
  const res = http.post(
    `${BASE}/api/chat/conversations/${state.id}/messages`,
    JSON.stringify({ text: `Recommend a movie about ${pick(WORDS)} and ${pick(WORDS)}` }),
    { headers: { "Content-Type": "application/json", Accept: "text/event-stream" }, tags: { name: "chat_turn" }, timeout: "120s" },
  );
  const ok = explain(check(res, {
    "chat 200": (x) => x.status === 200,
    "chat completed": (x) => typeof x.body === "string" && x.body.includes("message.completed"),
  }), "chat turn", res);
  chatFirstByte.add(res.timings.waiting);
  record(ok, chatDuration, res.timings.duration, {});
}

export function buy(data) {
  const movie = pick(data.movies);
  const json = { "Content-Type": "application/json" };
  const started = Date.now();
  const add = http.post(`${BASE}/api/cart/items`, JSON.stringify({ movieId: movie.id, offerType: movie.offerType }), {
    headers: json,
    tags: { name: "cart_add" },
  });
  if (add.status === 409) {
    // Already owned by this browser (k6 keeps one cookie jar per VU): not a failure of the store.
    return;
  }
  let ok = check(add, { "cart 200": (x) => x.status === 200 });
  if (ok) {
    const order = http.post(`${BASE}/api/orders`, null, {
      headers: { "Idempotency-Key": uuid() },
      tags: { name: "order_create" },
    });
    ok = check(order, { "order 201": (x) => x.status === 201 });
    if (ok) {
      const checkout = http.post(`${BASE}/api/orders/${order.json().id}/checkout`, null, { tags: { name: "checkout" } });
      ok = check(checkout, { "checkout 200": (x) => x.status === 200 });
      if (ok) {
        const session = checkout.json().checkoutUrl.split("/fake-checkout/")[1];
        const pay = http.post(`${BASE}/fake-checkout/${session}/pay`, null, { redirects: 0, tags: { name: "pay" } });
        ok = check(pay, { "pay redirect": (x) => x.status === 302 || x.status === 303 || x.status === 307 });
      }
    }
  }
  record(ok, buyDuration, Date.now() - started, {});
}

export function handleSummary(data) {
  const result = { level: LEVEL, rate: RATE, duration: DURATION, metrics: data.metrics, thresholds: {} };
  for (const [name, metric] of Object.entries(data.metrics)) {
    if (metric.thresholds) result.thresholds[name] = metric.thresholds;
  }
  const outputs = { stdout: textSummary(data) };
  if (OUT) outputs[OUT] = JSON.stringify(result, null, 2);
  return outputs;
}

function textSummary(data) {
  const m = data.metrics;
  const v = (name, stat) => (m[name] && m[name].values[stat] !== undefined ? m[name].values[stat] : NaN);
  const ms = (x) => (Number.isFinite(x) ? `${Math.round(x)} ms` : "-");
  const lines = [
    `level ${LEVEL}: ${RATE} actions/s for ${DURATION}`,
    `  http reqs ${v("http_reqs", "count")} (${v("http_reqs", "rate").toFixed(1)}/s), failed actions ${(v("action_failed", "rate") * 100).toFixed(2)} %, dropped iterations ${v("dropped_iterations", "count") || 0}`,
    `  page p95 ${ms(v("page_duration", "p(95)"))}, search p95 ${ms(v("search_duration", "p(95)"))}, chat first byte p95 ${ms(v("chat_first_byte", "p(95)"))}, chat turn p95 ${ms(v("chat_turn_duration", "p(95)"))}, buy p95 ${ms(v("buy_duration", "p(95)"))}`,
  ];
  return lines.join("\n") + "\n";
}
