#!/usr/bin/env node
// SEO audit of a running FilmSearch (I24, spec 11; used again in I25 against the public demo). Reads the sitemap of a
// base URL, fetches every listed page in every language without JavaScript, checks what search engines read, then
// spot-checks noindex pages, 404 and 308 cases, robots.txt and the internal revalidation route. Writes a Markdown
// summary; exits with 1 when there are errors.
//
//   node tools/seo-audit/audit.mjs --base https://localhost --insecure --out evals/reports/seo-audit.md
//
// Options: --base <url> (required), --api <url> (default: the base; /api is routed by Caddy), --out <file>,
// --concurrency <n> (default 6), --limit <n> (movie pages and person pages at most, each; default all), --insecure (accept a self-signed
// certificate, e.g. Caddy's local CA), --expect-noindex (only check that this environment cannot be indexed: I25).
import fs from "node:fs";
import path from "node:path";

const options = parseArgs(process.argv.slice(2));
if (!options.base) {
  console.error("Usage: node tools/seo-audit/audit.mjs --base <url> [--api <url>] [--out <file>] [--insecure]");
  process.exit(2);
}
if (options.insecure) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

const base = options.base.replace(/\/+$/, "");
const api = (options.api ?? base).replace(/\/+$/, "");
const concurrency = Number(options.concurrency ?? 6);
const limit = options.limit === undefined ? Infinity : Number(options.limit);
const locales = ["en", "ru", "sv"];
const userAgent = "FilmSearch-SEO-Audit/1.0 (+tools/seo-audit)";

/** Rules of spec 11 §5 (tools and pages agree on them: src/web/src/seo/text.ts). */
const titleLength = { min: 10, max: 65 };
const descriptionLength = { min: 50, max: 160 };

const errors = [];
const warnings = [];
const started = Date.now();

function error(check, url, message) {
  errors.push({ check, url, message });
}

function warn(check, url, message) {
  warnings.push({ check, url, message });
}

// ---------------------------------------------------------------------------------------------------------------
// HTTP and HTML helpers

async function get(url, accept = "text/html") {
  const response = await fetch(url, {
    redirect: "manual",
    headers: { "User-Agent": userAgent, Accept: accept },
  });
  return { status: response.status, headers: response.headers, text: await response.text() };
}

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };

function decode(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z0-9#]+);/gi, (match, name) => entities[name.toLowerCase()] ?? match);
}

/** Attributes of every tag `name` in the HTML (lower-case keys, decoded values). */
function tags(html, name) {
  const found = [];
  for (const match of html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))) {
    const attributes = {};
    for (const attribute of match[1].matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attributes[attribute[1].toLowerCase()] = decode(attribute[2] ?? attribute[3] ?? "");
    }
    found.push(attributes);
  }
  return found;
}

/** A URL in its normalized form (`https://host` and `https://host/` are the same URL). */
function normalize(url) {
  try {
    return new URL(url).href;
  } catch {
    return url;
  }
}

function head(html) {
  const end = html.search(/<\/head>/i);
  return end < 0 ? html : html.slice(0, end);
}

function parsePage(html) {
  const headHtml = head(html);
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(headHtml)?.[1];
  const metas = tags(headHtml, "meta");
  const links = tags(headHtml, "link");
  const jsonLd = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map(
    (match) => match[1],
  );
  return {
    lang: tags(html, "html")[0]?.lang,
    title: title === undefined ? undefined : decode(title).trim(),
    description: metas.find((meta) => meta.name === "description")?.content,
    robots: metas.find((meta) => meta.name === "robots")?.content,
    canonical: normalize(links.find((link) => link.rel === "canonical")?.href ?? ""),
    alternates: Object.fromEntries(
      links
        .filter((link) => link.rel === "alternate" && link.hreflang)
        .map((link) => [link.hreflang, normalize(link.href)]),
    ),
    jsonLd,
  };
}

/** The JSON-LD objects of a page, `@graph` flattened; a script that does not parse is an error. */
function jsonLdItems(url, scripts) {
  const items = [];
  for (const script of scripts) {
    try {
      const data = JSON.parse(script);
      items.push(...(Array.isArray(data) ? data : (data["@graph"] ?? [data])));
    } catch (failure) {
      error("JSON-LD parses", url, failure.message);
    }
  }
  return items;
}

function localized(pathname, locale) {
  if (locale === "en") {
    return pathname;
  }
  return pathname === "/" ? `/${locale}` : pathname.startsWith("/?") ? `/${locale}${pathname.slice(1)}` : `/${locale}${pathname}`;
}

async function pool(items, worker) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const item = items[next++];
        await worker(item);
      }
    }),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Sitemap

async function readSitemap() {
  const index = await get(`${base}/sitemap.xml`, "application/xml");
  if (index.status !== 200) {
    error("sitemap", `${base}/sitemap.xml`, `HTTP ${index.status}`);
    return [];
  }
  const files = [...index.text.matchAll(/<sitemap>\s*<loc>([^<]+)<\/loc>/g)].map((match) => decode(match[1]));
  if (files.length === 0) {
    error("sitemap", `${base}/sitemap.xml`, "the sitemap index lists no files");
  }
  const entries = [];
  for (const file of files) {
    const part = await get(file, "application/xml");
    if (part.status !== 200) {
      error("sitemap", file, `HTTP ${part.status}`);
      continue;
    }
    for (const url of part.text.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = normalize(decode(/<loc>([^<]+)<\/loc>/.exec(url[1])?.[1] ?? ""));
      const alternates = Object.fromEntries(
        [...url[1].matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/g)].map((m) => [
          m[1],
          normalize(decode(m[2])),
        ]),
      );
      for (const hreflang of [...locales, "x-default"]) {
        if (!alternates[hreflang]) {
          error("sitemap alternates", loc, `no xhtml:link for ${hreflang}`);
        }
      }
      if (!/<lastmod>/.test(url[1]) && /\/(?:movies|people|collections)\//.test(loc)) {
        warn("sitemap lastmod", loc, "a movie, person or collection URL without lastmod");
      }
      entries.push({ loc, alternates, file });
    }
  }
  return entries;
}

// ---------------------------------------------------------------------------------------------------------------
// Page checks

/**
 * Titles per language: a title must be unique among the pages of one language. An untranslated movie name may repeat
 * across languages: those pages are alternates of each other.
 */
const titles = new Map();
const pages = new Map();
const kinds = { movie: 0, person: 0, collection: 0, genre: 0, catalog: 0, other: 0 };

function kindOf(pathname) {
  if (/^\/(?:(?:ru|sv)\/)?movies\//.test(pathname)) return "movie";
  if (/^\/(?:(?:ru|sv)\/)?genres\//.test(pathname)) return "genre";
  if (/^\/(?:(?:ru|sv)\/)?people\//.test(pathname)) return "person";
  if (/^\/(?:(?:ru|sv)\/)?collections\//.test(pathname)) return "collection";
  if (/^\/(?:ru|sv)?$/.test(pathname)) return "catalog";
  return "other";
}

async function checkPage(url, locale) {
  const response = await get(url);
  if (response.status !== 200) {
    error("status 200", url, `HTTP ${response.status}${response.headers.get("location") ? ` → ${response.headers.get("location")}` : ""}`);
    return;
  }
  const page = parsePage(response.text);
  pages.set(url, page);
  const pathname = new URL(url).pathname;
  const kind = kindOf(pathname);
  kinds[kind]++;

  if (page.lang !== locale) error("html lang", url, `lang="${page.lang ?? ""}", expected "${locale}"`);
  if (!page.title) {
    error("title", url, "no <title>");
  } else {
    if (page.title.length < titleLength.min || page.title.length > titleLength.max) {
      error("title length", url, `${page.title.length} characters: "${page.title}"`);
    }
    const key = `${locale} ${page.title}`;
    const other = titles.get(key);
    if (other) error("title unique", url, `same title as ${other}: "${page.title}"`);
    else titles.set(key, url);
  }
  const description = page.description ?? "";
  if (description.length < descriptionLength.min || description.length > descriptionLength.max) {
    error("description length", url, `${description.length} characters`);
  }
  if (page.canonical !== url) error("canonical", url, `canonical is ${page.canonical ?? "missing"}`);
  if (/noindex/i.test(page.robots ?? "")) error("indexable", url, `meta robots "${page.robots}"`);
  const robotsHeader = response.headers.get("x-robots-tag");
  if (/noindex/i.test(robotsHeader ?? "")) {
    error("indexable", url, `X-Robots-Tag: ${robotsHeader} (indexing is off in this environment: SEO_ALLOW_INDEXING)`);
  }
  for (const hreflang of [...locales, "x-default"]) {
    if (!page.alternates[hreflang]) error("hreflang", url, `no alternate for ${hreflang}`);
  }
  if (page.alternates[locale] && page.alternates[locale] !== url) {
    error("hreflang", url, `the ${locale} alternate is ${page.alternates[locale]}, not the page itself`);
  }
  if (page.alternates["x-default"] && page.alternates["x-default"] !== page.alternates.en) {
    error("hreflang", url, "x-default is not the English URL");
  }

  const items = jsonLdItems(url, page.jsonLd);
  const types = items.map((item) => item["@type"]);
  if (kind === "movie") await checkMovie(url, locale, pathname, items);
  if (kind === "genre" || kind === "collection") {
    const collection = items.find((item) => item["@type"] === "CollectionPage");
    if (!collection?.mainEntity?.itemListElement?.length) error("JSON-LD fields", url, "no CollectionPage with an ItemList");
    if (!types.includes("BreadcrumbList")) error("JSON-LD fields", url, "no BreadcrumbList");
  }
  if (kind === "person") {
    // I26: ProfilePage about the Person, an ItemList of the person's movies, breadcrumbs.
    const profile = items.find((item) => item["@type"] === "ProfilePage");
    if (profile?.mainEntity?.["@type"] !== "Person" || !profile.mainEntity.name) {
      error("JSON-LD fields", url, "no ProfilePage with a named Person");
    }
    if (!profile?.hasPart?.itemListElement?.length) error("JSON-LD fields", url, "no ItemList of movies");
    if (!types.includes("BreadcrumbList")) error("JSON-LD fields", url, "no BreadcrumbList");
  }
  if (kind === "catalog") {
    for (const type of ["WebSite", "Organization"]) {
      if (!types.includes(type)) error("JSON-LD fields", url, `no ${type}`);
    }
  }
  for (const item of items) {
    if ("aggregateRating" in item) error("JSON-LD fields", url, "aggregateRating must not be used (spec 11 §6)");
  }
}

async function checkMovie(url, locale, pathname, items) {
  const movie = items.find((item) => item["@type"] === "Movie");
  if (!movie) {
    error("JSON-LD fields", url, "no Movie");
    return;
  }
  for (const field of ["name", "url"]) {
    if (!movie[field]) error("JSON-LD fields", url, `Movie without ${field}`);
  }
  if (!items.some((item) => item["@type"] === "BreadcrumbList")) error("JSON-LD fields", url, "no BreadcrumbList");

  // Prices come from the database: the page's offers must equal the API's (FR-SEO-5).
  const slug = pathname.split("/").at(-1);
  const response = await fetch(`${api}/api/movies/by-slug/${slug}`, {
    headers: { "User-Agent": userAgent, "Accept-Language": locale },
  });
  if (!response.ok) {
    error("JSON-LD prices", url, `the API answered ${response.status} for the slug`);
    return;
  }
  const details = await response.json();
  const expected = details.offers.map((offer) => `${(offer.priceMinor / 100).toFixed(2)} ${offer.currency}`).sort();
  const actual = (movie.offers ?? []).map((offer) => {
    for (const field of ["price", "priceCurrency", "availability"]) {
      if (!offer[field]) error("JSON-LD fields", url, `Offer without ${field}`);
    }
    return `${Number(offer.price).toFixed(2)} ${offer.priceCurrency}`;
  }).sort();
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    error("JSON-LD prices", url, `JSON-LD ${actual.join(", ") || "none"}, API ${expected.join(", ") || "none"}`);
  }
}

/** Every page lists the same alternates as its alternates do (hreflang must be reciprocal). */
function checkReciprocal(entries) {
  for (const entry of entries) {
    const set = JSON.stringify(entry.alternates);
    for (const [hreflang, url] of Object.entries(entry.alternates)) {
      const page = pages.get(url);
      if (page && JSON.stringify(Object.fromEntries(Object.entries(page.alternates).sort())) !== JSON.stringify(Object.fromEntries(Object.entries(entry.alternates).sort()))) {
        error("hreflang reciprocal", url, `alternates differ from the sitemap's for ${entry.loc} (${hreflang}): ${set}`);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Spot checks

async function spotChecks(entries) {
  const results = [];
  const expect = async (check, url, test) => {
    try {
      const message = await test();
      if (message) error(check, url, message);
      results.push({ check, url, ok: !message });
    } catch (failure) {
      error(check, url, failure.message);
      results.push({ check, url, ok: false });
    }
  };

  for (const pathname of ["/search?q=space", "/?sort=year", "/?genres=drama,horror", "/cart", "/ru/login", "/sv/chat"]) {
    const url = `${base}${pathname}`;
    await expect("noindex page", url, async () => {
      const page = parsePage((await get(url)).text);
      return /noindex/.test(page.robots ?? "") ? undefined : `meta robots "${page.robots ?? "missing"}"`;
    });
  }
  for (const pathname of [
    "/no-such-page",
    "/movies/no-such-movie-0000",
    "/genres/no-such-genre",
    "/people/no-such-person-0000",
    "/collections/no-such-collection-0000",
    "/de/movies/x",
  ]) {
    const url = `${base}${pathname}`;
    await expect("404", url, async () => {
      const { status } = await get(url);
      return status === 404 ? undefined : `HTTP ${status}`;
    });
  }

  const movie = entries.find((entry) => /\/movies\//.test(entry.loc));
  if (movie) {
    const slug = new URL(movie.loc).pathname.split("/").at(-1);
    const details = await (await fetch(`${api}/api/movies/by-slug/${slug}`)).json();
    const redirects = [
      [`/movies/${details.id}`, `/movies/${slug}`],
      [`/ru/movies/${details.id}`, `/ru/movies/${slug}`],
      [`/en/movies/${slug}`, `/movies/${slug}`],
      [`/sv/movies/${slug}/`, `/sv/movies/${slug}`],
    ];
    // I26: a person of the movie who is not in the sitemap has fewer than two movies: the page exists but is noindex.
    const listed = new Set(entries.map((entry) => new URL(entry.loc).pathname));
    const thin = [...details.directors, ...details.writers, ...details.cast].find(
      (person) => !listed.has(`/people/${person.slug}`),
    );
    if (thin) {
      const url = `${base}/people/${thin.slug}`;
      await expect("thin person page noindex", url, async () => {
        const response = await get(url);
        if (response.status !== 200) return `HTTP ${response.status}`;
        const page = parsePage(response.text);
        return /noindex/.test(page.robots ?? "") ? undefined : `meta robots "${page.robots ?? "missing"}"`;
      });
    }
    for (const [from, to] of redirects) {
      const url = `${base}${from}`;
      await expect("308", url, async () => {
        const response = await get(url);
        const locations = response.headers.get("location") ?? "";
        const target = new URL(locations, base).pathname;
        if (response.status !== 308) return `HTTP ${response.status}`;
        if (locations.includes(",")) return `several Location headers: ${locations}`;
        return target === to ? undefined : `Location ${target}, expected ${to}`;
      });
    }
  }

  await expect("robots.txt", `${base}/robots.txt`, async () => {
    const { status, text } = await get(`${base}/robots.txt`, "text/plain");
    if (status !== 200) return `HTTP ${status}`;
    if (/Disallow: \/\s*$/m.test(text) && !/Allow: \//.test(text)) return "everything is disallowed (SEO_ALLOW_INDEXING is off)";
    const missing = ["/cart", "/ru/cart", "/checkout/", "/library", "/chat", "/login", "/admin", "/api/"].filter(
      (rule) => !text.includes(`Disallow: ${rule}`),
    );
    if (missing.length > 0) return `no Disallow for ${missing.join(", ")}`;
    if (/Disallow: \/search/.test(text)) return "/search is disallowed: crawlers could not read its noindex";
    return /Sitemap: \S+\/sitemap\.xml/.test(text) ? undefined : "no Sitemap line";
  });

  await expect("internal route", `${base}/internal/revalidate`, async () => {
    const response = await fetch(`${base}/internal/revalidate`, { method: "POST", headers: { "User-Agent": userAgent } });
    return response.status === 404 ? undefined : `HTTP ${response.status}: the revalidation route is reachable from outside`;
  });
  return results;
}

// ---------------------------------------------------------------------------------------------------------------
// Run

if (options["expect-noindex"]) {
  await expectNoindex();
}

const entries = await readSitemap();
const limited = { movies: 0, people: 0 };
const selected = entries.filter((entry) => {
  const kind = /\/(movies|people)\//.exec(entry.loc)?.[1];
  return !kind || limited[kind]++ < limit;
});
const targets = selected.flatMap((entry) =>
  locales.map((locale) => ({
    url: entry.alternates[locale] ?? normalize(`${base}${localized(new URL(entry.loc).pathname, locale)}`),
    locale,
  })),
);
let done = 0;
await pool(targets, async ({ url, locale }) => {
  try {
    await checkPage(url, locale);
  } catch (failure) {
    error("fetch", url, failure.message);
  }
  if (++done % 300 === 0) console.error(`${done} / ${targets.length} pages`);
});
checkReciprocal(selected);
const spots = await spotChecks(entries);

// ---------------------------------------------------------------------------------------------------------------
// Report

const seconds = ((Date.now() - started) / 1000).toFixed(0);
const byCheck = (list) => {
  const groups = new Map();
  for (const item of list) groups.set(item.check, [...(groups.get(item.check) ?? []), item]);
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
};
const lines = [
  `# SEO audit of ${base}`,
  "",
  `Run ${new Date().toISOString()} by \`tools/seo-audit\` in ${seconds} s.`,
  "",
  "| | |",
  "|---|---|",
  `| Sitemap URLs | ${entries.length}${Number.isFinite(limit) ? ` (movies and people limited to ${limit} each)` : ""} |`,
  `| Pages fetched (all languages) | ${targets.length} (catalog ${kinds.catalog}, genre ${kinds.genre}, movie ${kinds.movie}, person ${kinds.person}, collection ${kinds.collection}, other ${kinds.other}) |`,
  `| Spot checks | ${spots.length} (${spots.filter((spot) => spot.ok).length} passed) |`,
  `| **Errors** | **${errors.length}** |`,
  `| Warnings | ${warnings.length} |`,
  "",
];
for (const [title, list] of [["Errors", errors], ["Warnings", warnings]]) {
  if (list.length === 0) continue;
  lines.push(`## ${title}`, "");
  for (const [check, items] of byCheck(list)) {
    lines.push(`### ${check} (${items.length})`, "");
    for (const item of items.slice(0, 20)) lines.push(`- ${item.url}: ${item.message}`);
    if (items.length > 20) lines.push(`- … and ${items.length - 20} more`);
    lines.push("");
  }
}
lines.push("## Spot checks", "", "| Check | URL | Result |", "|---|---|---|");
for (const spot of spots) lines.push(`| ${spot.check} | ${spot.url.replace(base, "")} | ${spot.ok ? "ok" : "**error**"} |`);
lines.push("");

const report = lines.join("\n");
if (options.out) {
  fs.mkdirSync(path.dirname(path.resolve(options.out)), { recursive: true });
  fs.writeFileSync(options.out, report);
  console.error(`Report: ${options.out}`);
}
console.log(report);
process.exit(errors.length > 0 ? 1 : 0);

/**
 * --expect-noindex (I25): the opposite check for every environment that is not the public demo (a local stack, a copy
 * of the demo, CI): robots.txt disallows everything and pages say noindex, so nothing but the demo can be indexed.
 */
async function expectNoindex() {
  const results = [];
  const robots = await get(`${base}/robots.txt`, "text/plain");
  results.push({
    url: "/robots.txt",
    ok: robots.status === 200 && /^Disallow:\s*\/\s*$/m.test(robots.text) && !/^Allow:/m.test(robots.text),
    detail: robots.text.split("\n").filter(Boolean).slice(0, 3).join(" · "),
  });
  for (const pathname of ["/", "/ru", "/sv/genres/drama", "/search", "/sitemap.xml"]) {
    const response = await get(`${base}${pathname}`);
    const header = response.headers.get("x-robots-tag") ?? "";
    results.push({ url: pathname, ok: /noindex/i.test(header), detail: `${response.status}, X-Robots-Tag: ${header || "missing"}` });
  }
  console.log(`# Indexing is off: ${base}\n\n| URL | Result | Detail |\n|---|---|---|`);
  for (const r of results) console.log(`| ${r.url} | ${r.ok ? "ok" : "**indexable**"} | ${r.detail} |`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}

function parseArgs(args) {
  const parsed = {};
  for (let i = 0; i < args.length; i++) {
    const name = args[i].replace(/^--/, "");
    if (name === "insecure" || name === "expect-noindex") parsed[name] = true;
    else parsed[name] = args[++i];
  }
  return parsed;
}
