# SEO audit

> [Docs](../../docs/README.md) › [Spec 11 — SEO](../../docs/spec/11-seo.md) › SEO audit

A crawler of our own (I24): it reads the sitemap of a running FilmSearch, fetches every page it lists in every
language **without JavaScript**, as a search engine's first pass does, and checks what [spec 11](../../docs/spec/11-seo.md)
promises. Used in I24 against the local compose stack and in [I25](../../docs/plan/iterations/I25-seo-launch-measurement.md)
against the public demo. Node 24, no packages.

```bash
node tools/seo-audit/audit.mjs --base https://localhost --insecure --out evals/reports/<date>_I24_seo-audit.md
```

| Option | Meaning |
|---|---|
| `--base <url>` | The site (required). Canonical URLs must start with it: run the stack with `PUBLIC_URL` = this URL. |
| `--api <url>` | Where `/api` answers (default: the base; Caddy routes it). Used to compare the JSON-LD prices with the database. |
| `--out <file>` | Also write the Markdown report to a file. |
| `--limit <n>` | Check at most `n` movie pages and `n` person pages (default: all of them, ×3 languages). |
| `--concurrency <n>` | Parallel requests (default 6). |
| `--insecure` | Accept a self-signed certificate (Caddy's local CA on `localhost`). |

The exit code is 1 when there is an error, so the audit can gate a release.

## What it checks

For every URL of the sitemap, in `en`, `ru` and `sv` (the `xhtml:link` alternates of the sitemap):

- HTTP 200 without a redirect; `<html lang>` is the page's language;
- a `<title>` of 10–65 characters, unique across the site; a meta description of 50–160 characters;
- `link rel=canonical` is the page's own URL; `hreflang` alternates for `en`, `ru`, `sv` and `x-default` (= English),
  the same set on every language version (reciprocal);
- no `noindex` (meta or `X-Robots-Tag`: a stack with `SEO_ALLOW_INDEXING=false` fails here on purpose);
- JSON-LD that parses: `Movie` with `name`, `url` and `Offer`s (`price`, `priceCurrency`, `availability`) plus a
  `BreadcrumbList` on movie pages, `CollectionPage` with an `ItemList` on genre and collection pages (I27), `ProfilePage` with a `Person`,
  an `ItemList` of movies and a `BreadcrumbList` on person pages (I26), `WebSite` and `Organization` on the catalog; no
  `aggregateRating`;
- the JSON-LD prices of a movie equal the API's (`GET /api/movies/by-slug/{slug}`).

Spot checks: `noindex` of search, filtered catalog and app pages, and of a thin person page (a person of a movie who is
not in the sitemap: fewer than two movies); 404 of unknown pages, slugs, genres, people, collections and language prefixes; 308 from the old id URLs, `/en/…` and trailing slashes (one `Location` header); `robots.txt` (private areas
disallowed in every language, `/search` allowed, the sitemap named); the revalidation route is not reachable from
outside (Caddy answers 404).

Not checked here: rendering with JavaScript, Core Web Vitals (Lighthouse), rich result eligibility (Google's Rich
Results Test). Those are manual lab checks of the iteration.

## Every other environment: `--expect-noindex`

The opposite check (I25): a local stack, a copy of the demo or CI must not be indexable. With `--expect-noindex` the
tool only checks that `robots.txt` is `Disallow: /` (and has no `Allow`) and that the catalog, a genre page, search
and the sitemap answer with `X-Robots-Tag: noindex`; exit code 1 otherwise.

```bash
node tools/seo-audit/audit.mjs --base https://localhost --insecure --expect-noindex
```

## Crawler visits: `bots.mjs`

Counts the requests of search engine, AI and social preview bots in Caddy's JSON access log (I25, spec 11 §10): per
bot the requests, unique URLs, status classes and pages per language, then per kind of URL (catalog, movie, genre,
search, robots, sitemap, assets, `/_next`, API). Bots are recognized by the user agent (Googlebot, Bingbot, YandexBot,
Applebot, GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, PerplexityBot, CCBot, Bytespider, Meta,
Amazonbot, Facebook / X / LinkedIn / Slack / Telegram / WhatsApp / Discord previews, SEO tools, then anything that looks
like a bot). A user agent can be faked: a real Googlebot is confirmed by a reverse DNS lookup of its IP, not done here.
`Google-Extended` and `Applebot-Extended` are only `robots.txt` tokens (they never visit), so they have no row.

Caddy writes the access log to stdout and to `/var/log/caddy/access.log` in the volume `caddy-logs` (rolled at 50 MB,
gzipped, kept 90 days), which survives deploys:

```bash
# on the server, in the deploy folder
docker compose cp proxy:/var/log/caddy ./access-logs
node bots.mjs access-logs --since 2026-12-01 --until 2026-12-14 --out crawlers.md   # files, folders (.log, .log.gz) or -
docker compose logs --no-log-prefix proxy | node bots.mjs -                         # the recent stdout log only
```

`--humans` adds a row for browsers and other clients (everything that is not a bot).

---

**See also:** [Spec 11 §10 Measurement](../../docs/spec/11-seo.md#10-measurement) · [I24 plan](../../docs/plan/iterations/I24-seo-features.md) · [Operator handbook](../../docs/handbook/operator.md)
