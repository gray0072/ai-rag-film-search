# I24 — SEO: slugs, metadata, structured data, sitemaps, genre pages, revalidation

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I24 · ← [I23](I23-nextjs-web-app.md) · → [I25](I25-seo-launch-measurement.md)

| | |
|---|---|
| **Status** | done |
| **Depends on** | I23 |
| **Parallel with** | — |
| **Spec** | [11 SEO](../../spec/11-seo.md) (all sections), [03 Catalog](../../spec/03-domain-model.md#catalog), [04 Catalog](../../spec/04-api.md#catalog), [08 §3](../../spec/08-data-ingestion.md#3-tmdb-import-i16) |
| **Requirements** | FR-SEO-2 … FR-SEO-11, NFR-12 |
| **Decision** | [ADR-0014](../../adr/0014-nextjs-web-app-for-seo.md) |

## Goal
Every indexable page of spec 11 §2 is ready for search engines and AI crawlers: a stable readable URL, a localized
title and description, canonical and `hreflang` links, Open Graph, JSON-LD with prices from the database, a place in
the sitemap. Genre landing pages exist. A TMDB import refreshes the cached pages of the changed movies within a minute.
An audit script proves all of it on a running stack.

## You will learn
URL design and redirects; canonicalization of a faceted catalog; `hreflang`; schema.org structured data and its rules;
sitemaps for a multilingual site; cache invalidation by event (tags) with a time-based safety net; Core Web Vitals and
the LCP image; auditing a site with your own crawler.

## Tasks

### API and data
- [x] `Movie.Slug` (spec 03): `MovieSlug` in Core (lower-case ASCII, transliteration of non-Latin letters, words joined
  by `-`, title + year, collisions `-2`, `-3` in order of creation); assigned once in `ICatalogWriter` upsert, never
  changed afterwards. Migration `I24_AddMovieSlugs` (expand: nullable column, backfill, then unique index and not
  null; expand / contract rule of spec 10 §6).
- [x] `slug` in `MovieSummary` and movie details; `GET /api/movies/by-slug/{slug}` (404 Problem Details for an
  unknown slug); `GET /api/catalog/sitemap` (spec 04): paged `{ slug, updatedAt }` of movies with an active offer, genre
  slugs, totals. Regenerate `openapi/v1.json` and `schema.d.ts`.
- [x] Revalidation after data changes (spec 11 §4, spec 08): `ICatalogChangeNotifier` in Core, HTTP implementation in
  Infrastructure (`Web:InternalUrl`, `Web:RevalidateSecret`, short timeout, no retries beyond one), called by the
  Worker after a TMDB import (changed movie ids), a seed load and a reindex (`catalog`). A failure is logged and
  counted (metric `filmsearch.web.revalidations` with outcome), never fails the job.

### Web
- [x] Movie route `/movies/[slug]`; `/movies/{guid}` answers 308 to the slug URL. Every link to a movie (catalog,
  search, similar movies, chat cards, library, cart) uses the slug.
- [x] Genre pages `/genres/[slug]` with `?page=N`: H1, a localized intro (2–3 sentences per genre in `en`, `ru`, `sv`;
  AI may draft them, a person reviews them; they live in the i18n resources), movies by popularity, links to the other
  genres. The catalog with exactly one genre filter has its canonical on the genre page. Genre chips on movie pages
  link to genre pages; the footer links all genres.
- [x] Metadata per spec 11 §5 with `generateMetadata`: title templates and descriptions from i18n resources, canonical,
  `alternates.languages` with `x-default`, Open Graph, Twitter card, `metadataBase` from `Seo:PublicBaseUrl`.
- [x] JSON-LD per spec 11 §6: builders for `Movie` + `Offer`, `BreadcrumbList`, `WebSite` + `Organization`,
  `CollectionPage` + `ItemList`; one serializer that escapes `<`; no `aggregateRating`.
- [x] `app/sitemap.ts` (sitemap index and parts) and `app/robots.ts` per spec 11 §7, with the environment guard from
  I23.
- [x] Caching per spec 11 §4: tags `movie:{id}` and `catalog`, at most 1 h; the revalidation route handler checks the
  secret and revalidates the given tags; API 5xx → 503 with `Retry-After`, not cached.
- [x] From I23: the server pages render per request (`dynamic = "force-dynamic"` in `app/[locale]/page.tsx` and
  `movies/[id]/page.tsx`, `cache: "no-store"` in `src/server/api.ts`): replace with the caching above. Decide
  `prefetch` on movie cards (a catalog page prefetches up to 20 movie routes). The not-found HTML is an empty shell
  drawn by the browser (root layout below `[locale]`, [I23 Result](I23-nextjs-web-app.md#result)): check how crawlers
  and the audit tool see it.
- [x] Performance per spec 11 §9: `next/image` with a custom loader to TMDB sizes, `fetchpriority="high"` on the poster,
  `preconnect`, explicit sizes; check the client bundle of the movie page for code that should stay on the server.

### Audit tool
- [x] `tools/seo-audit` (Node script, no new framework): reads the sitemap of a base URL, fetches every URL without
  JavaScript and checks status 200, `<html lang>`, a unique title of 10–65 characters, a description of 50–160,
  canonical = own URL, reciprocal `hreflang` incl. `x-default`, no `noindex` on sitemap URLs, JSON-LD parses and has
  the required fields, prices in JSON-LD equal the API's; then spot-checks `noindex` pages, 404 and 308 cases and
  `robots.txt`. Output: a Markdown summary. Used here against the compose stack and in I25 against the public demo.

### Tests
- [x] .NET unit: `MovieSlug` (transliteration of `ru` and `sv` letters, collisions, years missing), the notifier
  (secret header, failure does not throw).
- [x] .NET integration: slug on insert, unchanged on a title change; backfill of existing rows; `by-slug`; sitemap
  endpoint paging and filtering; the Worker calls the notifier with the changed ids after a `TmdbStub` import (stub web
  endpoint).
- [x] Web unit: metadata and alternates builders, JSON-LD builders and escaping (`</script>` in an overview), robots
  by environment, canonical rules of the catalog.
- [x] E2E (stub API, JavaScript off): movie and genre pages carry metadata and valid JSON-LD; 308 from id URLs; 404 for
  unknown slugs; sitemap and robots contents; revalidation endpoint rejects a wrong secret.

### Lab checks (numbers go to the Result; they are the "before" of I25)
- [x] `tools/seo-audit` against `deploy.sh local`: 0 errors.
- [x] Lighthouse (mobile) on the catalog, one movie and one genre page in the compose stack: SEO ≥ 95,
  performance ≥ 90, LCP and CLS recorded. (SEO 100 everywhere; performance ≥ 90 not reached on the genre page, see
  Result.)
- [ ] JSON-LD of one movie and one genre page pasted into the Rich Results Test and validator.schema.org: no errors.

### Docs
- [x] Spec 03, 04, 08, 11: remove the "planned" markers of I24, record deviations.
- [x] Handbook: administrator (an import refreshes pages; what slugs are), product owner (what the store shows to
  search engines; the levers: genre intros), operator (indexing switch per environment, revalidation failures),
  configuration reference (`Seo:*`, `Web:*`), customer (shareable links in three languages).
- [x] Guide ch. 15 "What FilmSearch does" matches the code; pitfalls met added.
- [x] Journal: I24 row, problems met. Result section with the lab numbers.

## Out of scope
- Person pages ([I26](I26-people-pages.md)) and collections ([I27](I27-ai-collections.md)).
- Search Console, Bing, field data and outcome metrics ([I25](I25-seo-launch-measurement.md)).
- `llms.txt` and other AI-crawler conventions without a standard (reconsider in I25 with the crawler logs).
- Localized slugs (one slug for all languages).

## Acceptance criteria
- [x] Each FR-SEO-2 … FR-SEO-11 is shown by a test or by the audit.
- [x] `tools/seo-audit` reports 0 errors on the compose stack; Lighthouse mobile SEO ≥ 95 and performance ≥ 90 on
  the three pages (`NFR-12`, lab). (Audit 0 errors, SEO 100; performance 92 / 88–95 / 82–83: the genre page misses
  90, a follow-up for I25.)
- [x] After a TMDB import that changes a movie (stub), its page shows the change on the next request, without waiting
  for the 1-hour limit; with the web app down, the import still succeeds and logs the failed revalidation.
- [x] An old `/movies/{guid}` link from the chat history opens the movie through a 308.
- [x] Build, format and all tests pass locally before the push, and in CI; OpenAPI document and types up to date.
  (Locally; CI runs with the push.)
- [x] Docs updated.

## Open questions
- Transliteration for slugs of movies with only a Russian title (all seed movies have English titles; manual movies
  may not).
- Whether movies without an active offer get a page (default: a page without the offers, not in the sitemap).

## Result

Done in one session ([S31](../../prompts/sessions/2026-11-24_S31_seo-features.md), 2026-11-24).

**What was done**
- **Slugs** (FR-SEO-3): `MovieSlug` in Core (Russian and Ukrainian Cyrillic transliterated, accents dropped,
  apostrophes removed, `movie-{year}` for a title without Latin letters, cut at 80 characters on a word, `-2`, `-3` for
  collisions); `CatalogWriter` assigns it to new movies under the upsert lock and never changes it. Migration
  `I24_AddMovieSlugs`: nullable column and unique index, a backfill in creation order through a temporary SQL function
  (a frozen copy of the rules), then `NOT NULL`. `slug` in `MovieSummary`, `MovieDetails`, the assistant's `MovieCard`,
  `CartLine` and `LibraryItem` (nullable there). `GET /api/movies/by-slug/{slug}`, `GET /api/catalog/sitemap`.
- **Revalidation** (FR-SEO-10): `ICatalogChangeNotifier` (Core) and `WebRevalidationNotifier` (Infrastructure, `Web:*`
  options, 5 s timeout, one more try, no standard resilience handler, metric `web.revalidations` by outcome). Called
  with the changed movies by the TMDB import (created, data or prices changed: `UpsertResult.ChangedMovieIds`), with
  `catalog` by the seed load and by a reindex that embedded or deleted vectors. The web app's
  `POST /internal/revalidate` checks the bearer secret (timing-safe) and expires `movie:{id}` at once, `movies` /
  `catalog` stale-while-revalidate. Caddy answers 404 for `/internal/*` from outside.
- **Web**: `/movies/[slug]` (ISR: rendered on the first request, cached; the id URL answers 308 in the proxy),
  `/genres/[slug]` with localized intros (19 genres × 3 languages, drafted with AI: **to be reviewed by the owner**),
  breadcrumbs, genre links from movie pages and the footer, pagination as real links, `generateMetadata` for catalog,
  movie and genre pages (`src/seo/metadata.ts`), JSON-LD builders and the escaping serializer (`src/seo/jsonLd.ts`),
  `/sitemap.xml` with `/sitemaps/{pages,genres,movies-n}.xml`, `robots.txt` with the private areas in every language,
  `/og-image.png` and `/logo.png` (`next/og`), cached API responses with tags (`serverApi(locale, tags)`),
  `next/image` with a TMDB loader, every movie link by slug (catalog, search, similar, chat cards, cart, library).
- **Performance**: the chat panel of the header drawer is loaded on open (`next/dynamic`), the browser gets only the
  page language's texts, the first two posters of a grid load eagerly, the filter panel starts with the server's
  genres (catalog CLS 0.137 → 0).
- **Deployment**: `WEB_REVALIDATE_SECRET` (required) and `SEO_PUBLIC_BASE_URL` (= `PUBLIC_URL`) in compose,
  `Web__InternalUrl=http://web:3000`; Caddy maps a 500 of the web app to 503 with `Retry-After: 120`; the AppHost
  generates the secret (`web-revalidate-secret`) and sets the web app's public URL.
- **Audit tool**: `tools/seo-audit/audit.mjs` (Node, no packages) with a README.
- **Tests**: .NET unit `MovieSlugTests`, `WebRevalidationNotifierTests`, TMDB importer notifications; integration
  `MovieSlugApiTests` (slugs on insert, title change, collisions, the real migration's backfill on old rows), catalog
  by-slug / sitemap / inactive offers, the Worker's revalidation with `WebAppStub` (and with the stub down). Web unit
  `seo.test.ts` (URLs, titles, metadata, JSON-LD, escaping, sitemaps), `routes.test.ts` (revalidation endpoint, robots
  by environment, catalog canonical rules), `GenrePage.test.tsx`, proxy redirects; e2e `seo.spec.ts` (13 tests,
  JavaScript off) against the extended stub API.

**Lab numbers** (the "before" of I25; compose stack on the laptop, `SEO_ALLOW_INDEXING=true`, LM Studio off)

| Check | Result |
|---|---|
| `tools/seo-audit` | 1019 sitemap URLs → 3057 pages in three languages + 16 spot checks: **0 errors, 0 warnings**, 65 s ([report](../../../evals/reports/2026-11-24_I24_seo-audit.md)). First run: 118 errors (112 duplicate titles, 6 from a trailing-slash comparison in the tool) |
| Lighthouse 12, mobile, catalog `/` | SEO 100, performance 92, accessibility 95, best practices 100; LCP 3.0 s, CLS 0, TBT 190 ms |
| Lighthouse, movie `/movies/fight-club-1999` | SEO 100, performance 88–95 (two runs), accessibility 100; LCP 2.3–3.3 s, CLS 0.003 |
| Lighthouse, genre `/genres/drama` | SEO 100, performance 82–83, accessibility 98; LCP 4.1 s (the first poster), CLS 0–0.003 |
| Revalidation | title changed in the database: cached page unchanged → one call → the next request shows the new title |
| API stopped | cached movie page 200; uncached genre page 503 with `Retry-After: 120` |
| Bundle | movie page JS (gzip) 309 KB → 245 KB after the lazy chat panel and one language's texts (the HTML carries that language's texts instead: 39 → 60 KB uncompressed) |

Not done: the Rich Results Test and validator.schema.org (they need a public URL or the owner's browser): I25 on the
demo. Lighthouse performance ≥ 90 is not reached on the genre page (simulated slow 4G, the first poster from the TMDB
CDN): measure on the demo in I25; levers: a smaller shared client bundle (Radix, TanStack Query), preloading the first
poster.

**Deviations from the plan**
- Sitemaps are route handlers (`app/sitemap.xml/route.ts`, `app/sitemaps/[file]/route.ts`) instead of `app/sitemap.ts`:
  the convention has no sitemap index with named parts.
- The id → slug 308 is in the proxy: Next.js 16.4 sends `Location` twice when an ISR page redirects on a cache miss.
- A failing page answers 503 through Caddy (Next.js can only answer 500 for a page); in development it stays 500.
- A catalog filtered by exactly one genre gets a canonical to the genre page **instead of** `noindex` (the two
  contradict each other); spec 11 §2 says so now.
- Tags: `movies` (lists, slug lookups, similar movies) and `genres` next to `catalog` and `movie:{id}`; only
  `movie:{id}` expires at once (spec 11 §4).
- Titles: a localized short template, and the director for movies whose slug has a collision suffix (two "The Odyssey
  (2026)" in the seed); the audit checks uniqueness per language.
- Added: `htmlLimitedBots: /.*/` (metadata in `<head>` for every client), breadcrumbs, pagination as links, the
  performance work above, the movie page's `generateStaticParams` (ISR), `/og-image.png` and `/logo.png`.
- `prefetch={false}` on movie cards: a catalog page would otherwise render up to 20 movie pages in the background.

**Decisions**: one slug for all languages from the English title (no localized slugs, as planned); slugs are never
reassigned; movies without an active offer keep their page (without offers) but leave the sitemap; the not-found page
stays an empty shell with 404 and `noindex` (the audit and crawlers go by the status).

**Follow-ups**: review the genre intros (product owner); Rich Results Test and validator on the demo (I25); genre page
performance; a page for the person (I26) and the collections (I27) reuse `src/seo`. Upgrading the demo needs
`WEB_REVALIDATE_SECRET` in `deploy/.env` before the deploy.

**New packages**: none (the audit uses Node's `fetch`; Lighthouse ran through `npx` for the lab check only).

---

**See also:** [Spec 11 SEO](../../spec/11-seo.md) · [ADR-0014](../../adr/0014-nextjs-web-app-for-seo.md) ·
[Guide ch. 15](../../guide/15-seo-and-server-rendering.md) · [Roadmap](../roadmap.md)
