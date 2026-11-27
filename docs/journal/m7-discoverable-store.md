# M7 — Discoverable store

> [Docs](../README.md) › [Journal](README.md) › M7 Discoverable store

**Plan:** make the store findable by search engines and AI answer engines: server-rendered public pages on Next.js,
a URL per language, metadata, structured data and sitemaps, then numbers from the search consoles
([roadmap](../plan/roadmap.md#milestones), [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md),
[spec 11](../spec/11-seo.md), [guide ch. 15](../guide/15-seo-and-server-rendering.md)). Planned in session S29.
**Fact so far:** I23 and I24 done on 2026-11-24, one session each (S30, S31); I28 and the local part of I25 on
2026-11-26 (S32); I26 on 2026-11-26 (S33); I27 on 2026-11-27 (S34); I25 waits for the public demo.

| Iteration | Planned sessions | Fact | Key number |
|---|---|---|---|
| [I23 Next.js web app](#i23--nextjs-web-app) | 2–3 | S30 | 50 movie pages without cookies: 0 `Set-Cookie`, 0 new owners |
| [I24 SEO features](#i24--seo-features) | 2 | S31 | Audit of 3057 pages: 0 errors; Lighthouse SEO 100 |
| [I26 Person pages](#i26--person-pages) | 1 | S33 | Audit of 8580 pages (5523 person pages): 0 errors |
| [I27 AI-assisted collections](#i27--ai-assisted-collections) | 2 | S34 | 15 drafts: 0 movies outside the members in final texts; precision 85% |
| [I28 Capacity plan and load tests](#i28--capacity-plan-and-load-tests) | 1 | S32 | 2 vCPU / 4 GB holds ~15 000 users a day; the Next.js process is the first limit |

---

## I23 — Next.js web app

[Plan](../plan/iterations/I23-nextjs-web-app.md) · [Session S30](../prompts/sessions/2026-11-24_S30_nextjs-web-app.md) ·
[ADR-0014](../adr/0014-nextjs-web-app-for-seo.md)

**Built:** the web app on Next.js 16 (App Router) with every feature of I22. The catalog and the movie page are server
components: the HTML has the titles, the overview and the prices (also with JavaScript off), the movie page answers 404
for an unknown id. Every page has a URL per language (`/movies/…`, `/ru/movies/…`, `/sv/movies/…`; `/en/…` → 308) and
`<html lang>`; the language switcher keeps the page and remembers the choice for `/`. App pages and filtered catalog
pages are `noindex, follow`; with `SEO_ALLOW_INDEXING` off (the default) `robots.txt` disallows everything and every
page carries `X-Robots-Tag: noindex`. Server rendering is anonymous and calls only catalog endpoints. The deployment got
a fourth image (`filmsearch-proxy`, Caddy) next to the Next.js server (`filmsearch-web`); a page render is one trace
with its API calls:

![A movie page render in the Aspire dashboard: the web server's spans with the two API calls and their queries as children](../images/screenshots/nextjs-page-trace.png)

| Check | Result |
|---|---|
| Movie page render (dev, warm) | 0.22 s: the two API calls (details, similar movies) run in parallel, 83 and 94 ms |
| Chat stream through the dev server | 1 chunk at the end → 55 chunks over 3.7 s after `compress: false` |
| 50 movie pages without cookies (compose) | 0 `Set-Cookie`, owners 6 → 6 |
| Tests | 92 web unit (79 ported + 13 new), 12 server rendering e2e (new, in CI), 7 smoke, 530 .NET |
| Images | `filmsearch-web` 305 MB (Node 24 Alpine + standalone server), `filmsearch-proxy` 92 MB |

| Problem | Cause | Solution |
|---|---|---|
| Next.js would treat the page components as routes | `src/pages` is the Pages Router folder | Renamed to `src/views`; routes are thin files in `src/app/[locale]` |
| `next build` failed on prerendered pages | `useSearchParams()` outside a Suspense boundary | `ClientPage` (a boundary) around client pages; the layout reads no query-string hook |
| Text typed into the search box right after load was lost (smoke test, 1 in 3 runs) | The box was in a Suspense boundary; the router updated before it was hydrated, so React rendered it again | The header reads `window.location` in handlers and effects; the box is a `GET /search` form until hydration |
| Server rendering could not reach the API in development | Node trusts neither the ASP.NET dev certificate nor, with `NODE_USE_SYSTEM_CA`, the Windows store here | `WithDeveloperCertificateTrust(true)` on the web resource of the AppHost |
| The chat answer arrived at once through the dev server | Next.js gzip buffered the rewritten SSE response | `compress: false` (Caddy compresses in the deployment) |
| `next build` type check failed in a generated file | Next's route types do not pass `noUnusedLocals` | Unused code is checked by ESLint instead |
| A new `AGENTS.md` appeared in `src/web` | Next.js 16.4 writes one for coding agents | `agentRules: false`; the repository's AGENTS.md covers it |
| A 404 page has an empty HTML body | The root layout is below `[locale]`; Next.js sends a shell and the browser draws the not-found page | Accepted: status 404 and `noindex` are what crawlers use |
| The dashboard filled with traces of `/robots.txt` | Caddy's active health check of the web server every 5 s | Passive retries only (`lb_try_duration`) |
| `AddNextJsApp` did not build (warning as error) | The Aspire API is experimental | `AddJavaScriptApp(…, "dev")` with `WithHttpEndpoint(env: "PORT")` |

**Plan vs fact:** one session instead of 2–3. The router shim (`@/lib/router` with React Router's names) kept the
component changes to imports, and the memory router kept `renderApp(url)`, so the 79 component tests were ported almost
unchanged. Deviations: no page caching yet (moved to I24 with the revalidation it needs), the 404 HTML shell, and the
5xx → 503 rule of spec 11 §4 moved to I24.

---

## I24 — SEO features

[Plan](../plan/iterations/I24-seo-features.md) · [Session S31](../prompts/sessions/2026-11-24_S31_seo-features.md) ·
[Spec 11](../spec/11-seo.md) · [Audit report](../../evals/reports/2026-11-24_I24_seo-audit.md)

**Built:** readable movie URLs (`/movies/the-godfather-1972`; Cyrillic transliterated, `-2` for collisions, never
changed; old id URLs → 308), genre landing pages with localized intros, metadata (localized titles fitted to 65
characters, descriptions, canonical, `hreflang` with `x-default`, Open Graph, Twitter), JSON-LD (`Movie` with `Offer`s
priced from the database, `BreadcrumbList`, `CollectionPage`, `WebSite`, `Organization`), a sitemap index with all
three languages, `robots.txt` with the private areas, cached server pages (API responses under tags, movie pages ISR)
refreshed by the Worker after an import, 503 with `Retry-After` when a page cannot render, `next/image` with TMDB's own
sizes, and `tools/seo-audit`, a crawler that checks all of it.

| Check | Result |
|---|---|
| `tools/seo-audit` on the compose stack (indexing on) | 1019 sitemap URLs, 3057 pages, 16 spot checks: **0 errors** (first run: 118) |
| Lighthouse mobile, catalog / movie / genre | SEO 100 / 100 / 100; performance 92 / 88–95 / 82–83; CLS 0 / 0.003 / 0.003 |
| A changed movie (title changed in the database, revalidation call) | new title on the next request; other cached pages kept |
| API stopped | cached movie page 200; an uncached genre page 503 with `Retry-After: 120` |
| Client JavaScript of a movie page (gzip) | 309 → 245 KB after the lazy chat panel and one language's texts |
| Tests | .NET 576 (+46: slugs, the notifier, the migration's backfill, by-slug, sitemap, Worker revalidation), web 120 unit (+28), 25 server rendering e2e (+13) |

| Problem | Cause | Solution |
|---|---|---|
| Two `Location` headers on the 308 from an id URL | Next.js 16.4 duplicates it when a cached (ISR) page redirects on a cache miss | The proxy does the redirect (one API call for old URLs only) |
| Canonical and `hreflang` missing in `<head>` on genre pages for the audit and Playwright | Next.js streams metadata of dynamic pages into `<body>` for clients it does not know as bots | `htmlLimitedBots: /.*/` |
| 112 duplicate titles in the first audit | Untranslated names with a non-localized short template; two movies "The Odyssey (2026)" | Localized short templates; the director tells colliding movies apart; uniqueness is checked per language |
| Every movie page answered 503 after one revalidation while the API was down | The shared `movies` tag expired at once (`expire: 0`) | Only `movie:{id}` expires at once; `movies` and `catalog` are stale-while-revalidate (`"max"`) |
| Catalog CLS 0.137 | The filter panel's genres arrived after hydration | The layout's server-loaded genres are the query's initial data |
| The Markdown renderer in every public page (≈ 45 KB gzip) | The assistant drawer in the header imported the chat panel | `next/dynamic` when the drawer opens |
| A first audit flagged `https://localhost` vs `https://localhost/` | Next.js writes the root canonical without the slash | The audit normalizes URLs |
| Backfill of existing slugs in SQL vs new slugs in C# | Two implementations of one rule | One migration function, frozen with the migration; an integration test runs the real migration on old rows and compares with `MovieSlug` |

**Plan vs fact:** one session instead of two. Deviations: route handlers instead of `app/sitemap.ts` (no sitemap
index in the convention), the id → slug redirect in the proxy, Caddy maps the web app's 500 to 503 (Next.js cannot set
503 for a page), the single-genre catalog gets a canonical instead of `noindex` (they contradict), performance ≥ 90 met
on the catalog and (mostly) the movie page but not on the genre page in the lab (follow-up for I25 on the demo), the
Rich Results Test was not run (needs a public URL or the owner's browser: I25).

---

## I26 — Person pages

[Plan](../plan/iterations/I26-people-pages.md) · [Session S33](../prompts/sessions/2026-11-26_S33_people-pages.md) ·
[Spec 11 §2](../spec/11-seo.md#2-pages) · [Audit report](../../evals/reports/2026-11-26_I26_seo-audit.md)

**Built:** a page per director, writer and actor (`/people/christopher-nolan`, in three languages) with their movies
by role, newest first, linked from every movie page; slugs from the name with the movie slug rules, never changed;
metadata, `ProfilePage` / `Person` JSON-LD with the TMDB profile, breadcrumbs, `people-{n}.xml` in the sitemap index.
A person with fewer than two movies keeps the page but is `noindex` and not in the sitemap (thin content).

| Check | Result |
|---|---|
| People of the seed with an indexable page | 1841 of 8957 (2+ movies), 188 with 5+ |
| Backfill of the migration on the load test database | 8957 unique slugs, 6 numbered collisions |
| `tools/seo-audit` on the local stack (indexing on) | 2860 sitemap URLs, 8580 pages, 18 spot checks: **0 errors** (first run) |
| Tests | .NET 597 (+18: slugs, writer collisions, the endpoints, the backfill), web 125 unit (+5), 28 server rendering e2e (+3) |

**Plan vs fact:** one session as planned. Deviations: people come from their own sitemap endpoint, no `person:{id}`
cache tag (a person only changes with their movies, cached under `movies`), `ProfilePage` around the `Person`.

## I27 — AI-assisted collections

[Plan](../plan/iterations/I27-ai-collections.md) · [Session S34](../prompts/sessions/2026-11-27_S34_ai-collections.md) ·
[ADR-0015](../adr/0015-collections-in-a-content-module.md) ·
[Gemma report](../../evals/reports/2026-11-27_collections_gemma-4-e4b.md) ·
[DeepSeek report](../../evals/reports/2026-11-27_collections_deepseek-v4.1-flash.md)

**Built:** themed collection pages (`/collections/{slug}`) in a new Content module. An admin types a theme; the store's
hybrid search with query understanding picks 12 movies; the chat model writes a title and an intro in three languages
from those movies' data only, checked for grounding; a person reorders, edits and publishes. Publish checks members,
texts and grounding; changes refresh the web pages by slug. A new evaluation suite measures the drafts.

| Check | Gemma 4 E4B (local) | DeepSeek V4.1 Flash |
|---|---|---|
| Member precision (rule labels, ceiling 93%) / judged | 85% / 85% | 85% / 86% |
| Movies outside the members in final texts | 0 | 0 |
| Fluency en / ru / sv | 5.00 / 3.93 / 2.80 | 5.00 / 4.47 / 4.07 |
| Unsupported claims per draft | 3.3 | 1.2 |

**Plan vs fact:** one session instead of two. Deviations: tag `collection:{slug}` instead of `collection:{id}`, texts
are rewritten by the model only in drafts, publishing needs 3 movies and all three languages. The local model is good
enough to draft but not to publish Swedish text without heavy editing; a stronger model costs cents per collection.

## I28 — Capacity plan and load tests

[Plan](../plan/iterations/I28-capacity-load-tests.md) · [Session S32](../prompts/sessions/2026-11-26_S32_seo-launch-prep-capacity.md) ·
[Capacity plan](../plan/production-capacity.md) · [Load test report](../../evals/reports/2026-11-26_I28_load-test.md) ·
[Runbook](../runbooks/load-testing.md)

**Built:** load tests of the whole compose stack squeezed into the CPU and memory of small servers (one shared
`cpuset` and memory limits per service, profiles `xs` to `l`), an AI stub with a provider's latency instead of a paid
model, a k6 script with a store's mix of actions (pages, search, chat, purchases) and the service levels as
thresholds; then a capacity plan for the owner: users per server size, five steps of growth with cost on AWS and
Azure and three AI model tiers, alerts and capacity signals.

| Check | Result |
|---|---|
| Holds (actions/s on the laptop), xs · s · s ×2 web · m · m ×3 · l ×4 | 10 · 20 · 40 · 60 · 80 · 160 |
| First bottleneck | The Next.js process (~2.5 % of a core per action/s, cached pages included); API, PostgreSQL and the AI path far from their limits |
| The launch server | 2 vCPU / 4 GB: ~15 000 users a day with headroom, 30 000 with two web processes |
| Tests | .NET 579 (+3: revalidation of every web replica) |

**Plan vs fact:** one session, as planned, next to the local part of I25. The plan had no scaling work: the first
runs showed one Node process as the limit on every size, so `WEB_REPLICAS`, Caddy balancing over every replica and a
revalidation call to each replica (each has its own page cache) were added. A run on battery power gave wrong numbers
and was repeated (the runner warns now). The access log was the container's stdout, lost on every deploy: it goes to a
volume now, which I25 needs for 8 weeks of crawler counts.

---

**Previous:** [M5 Production ready](m5-production-ready.md) · **Back to:** [Journal](README.md) ·
**See also:** [Spec 11 SEO](../spec/11-seo.md) · [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md) ·
[Production capacity plan](../plan/production-capacity.md) ·
[Guide ch. 15](../guide/15-seo-and-server-rendering.md)
