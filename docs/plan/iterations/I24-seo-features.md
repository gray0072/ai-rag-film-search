# I24 — SEO: slugs, metadata, structured data, sitemaps, genre pages, revalidation

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I24 · ← [I23](I23-nextjs-web-app.md) · → [I25](I25-seo-launch-measurement.md)

| | |
|---|---|
| **Status** | todo |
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
- [ ] `Movie.Slug` (spec 03): `MovieSlug` in Core (lower-case ASCII, transliteration of non-Latin letters, words joined
  by `-`, title + year, collisions `-2`, `-3` in order of creation); assigned once in `ICatalogWriter` upsert, never
  changed afterwards. Migration `I24_AddMovieSlugs` (expand: nullable column, backfill, then unique index and not
  null; expand / contract rule of spec 10 §6).
- [ ] `slug` in `MovieSummary` and movie details; `GET /api/movies/by-slug/{slug}` (404 Problem Details for an
  unknown slug); `GET /api/catalog/sitemap` (spec 04): paged `{ slug, updatedAt }` of movies with an active offer, genre
  slugs, totals. Regenerate `openapi/v1.json` and `schema.d.ts`.
- [ ] Revalidation after data changes (spec 11 §4, spec 08): `ICatalogChangeNotifier` in Core, HTTP implementation in
  Infrastructure (`Web:InternalUrl`, `Web:RevalidateSecret`, short timeout, no retries beyond one), called by the
  Worker after a TMDB import (changed movie ids), a seed load and a reindex (`catalog`). A failure is logged and
  counted (metric `filmsearch.web.revalidations` with outcome), never fails the job.

### Web
- [ ] Movie route `/movies/[slug]`; `/movies/{guid}` answers 308 to the slug URL. Every link to a movie (catalog,
  search, similar movies, chat cards, library, cart) uses the slug.
- [ ] Genre pages `/genres/[slug]` with `?page=N`: H1, a localized intro (2–3 sentences per genre in `en`, `ru`, `sv`;
  AI may draft them, a person reviews them; they live in the i18n resources), movies by popularity, links to the other
  genres. The catalog with exactly one genre filter has its canonical on the genre page. Genre chips on movie pages
  link to genre pages; the footer links all genres.
- [ ] Metadata per spec 11 §5 with `generateMetadata`: title templates and descriptions from i18n resources, canonical,
  `alternates.languages` with `x-default`, Open Graph, Twitter card, `metadataBase` from `Seo:PublicBaseUrl`.
- [ ] JSON-LD per spec 11 §6: builders for `Movie` + `Offer`, `BreadcrumbList`, `WebSite` + `Organization`,
  `CollectionPage` + `ItemList`; one serializer that escapes `<`; no `aggregateRating`.
- [ ] `app/sitemap.ts` (sitemap index and parts) and `app/robots.ts` per spec 11 §7, with the environment guard from
  I23.
- [ ] Caching per spec 11 §4: tags `movie:{id}` and `catalog`, at most 1 h; the revalidation route handler checks the
  secret and revalidates the given tags; API 5xx → 503 with `Retry-After`, not cached.
- [ ] From I23: the server pages render per request (`dynamic = "force-dynamic"` in `app/[locale]/page.tsx` and
  `movies/[id]/page.tsx`, `cache: "no-store"` in `src/server/api.ts`): replace with the caching above. Decide
  `prefetch` on movie cards (a catalog page prefetches up to 20 movie routes). The not-found HTML is an empty shell
  drawn by the browser (root layout below `[locale]`, [I23 Result](I23-nextjs-web-app.md#result)): check how crawlers
  and the audit tool see it.
- [ ] Performance per spec 11 §9: `next/image` with a custom loader to TMDB sizes, `fetchpriority="high"` on the poster,
  `preconnect`, explicit sizes; check the client bundle of the movie page for code that should stay on the server.

### Audit tool
- [ ] `tools/seo-audit` (Node script, no new framework): reads the sitemap of a base URL, fetches every URL without
  JavaScript and checks status 200, `<html lang>`, a unique title of 10–65 characters, a description of 50–160,
  canonical = own URL, reciprocal `hreflang` incl. `x-default`, no `noindex` on sitemap URLs, JSON-LD parses and has
  the required fields, prices in JSON-LD equal the API's; then spot-checks `noindex` pages, 404 and 308 cases and
  `robots.txt`. Output: a Markdown summary. Used here against the compose stack and in I25 against the public demo.

### Tests
- [ ] .NET unit: `MovieSlug` (transliteration of `ru` and `sv` letters, collisions, years missing), the notifier
  (secret header, failure does not throw).
- [ ] .NET integration: slug on insert, unchanged on a title change; backfill of existing rows; `by-slug`; sitemap
  endpoint paging and filtering; the Worker calls the notifier with the changed ids after a `TmdbStub` import (stub web
  endpoint).
- [ ] Web unit: metadata and alternates builders, JSON-LD builders and escaping (`</script>` in an overview), robots
  by environment, canonical rules of the catalog.
- [ ] E2E (stub API, JavaScript off): movie and genre pages carry metadata and valid JSON-LD; 308 from id URLs; 404 for
  unknown slugs; sitemap and robots contents; revalidation endpoint rejects a wrong secret.

### Lab checks (numbers go to the Result; they are the "before" of I25)
- [ ] `tools/seo-audit` against `deploy.sh local`: 0 errors.
- [ ] Lighthouse (mobile) on the catalog, one movie and one genre page in the compose stack: SEO ≥ 95,
  performance ≥ 90, LCP and CLS recorded.
- [ ] JSON-LD of one movie and one genre page pasted into the Rich Results Test and validator.schema.org: no errors.

### Docs
- [ ] Spec 03, 04, 08, 11: remove the "planned" markers of I24, record deviations.
- [ ] Handbook: administrator (an import refreshes pages; what slugs are), product owner (what the store shows to
  search engines; the levers: genre intros), operator (indexing switch per environment, revalidation failures),
  configuration reference (`Seo:*`, `Web:*`), customer (shareable links in three languages).
- [ ] Guide ch. 15 "What FilmSearch does" matches the code; pitfalls met added.
- [ ] Journal: I24 row, problems met. Result section with the lab numbers.

## Out of scope
- Person pages ([I26](I26-people-pages.md)) and collections ([I27](I27-ai-collections.md)).
- Search Console, Bing, field data and outcome metrics ([I25](I25-seo-launch-measurement.md)).
- `llms.txt` and other AI-crawler conventions without a standard (reconsider in I25 with the crawler logs).
- Localized slugs (one slug for all languages).

## Acceptance criteria
- [ ] Each FR-SEO-2 … FR-SEO-11 is shown by a test or by the audit.
- [ ] `tools/seo-audit` reports 0 errors on the compose stack; Lighthouse mobile SEO ≥ 95 and performance ≥ 90 on
  the three pages (`NFR-12`, lab).
- [ ] After a TMDB import that changes a movie (stub), its page shows the change on the next request, without waiting
  for the 1-hour limit; with the web app down, the import still succeeds and logs the failed revalidation.
- [ ] An old `/movies/{guid}` link from the chat history opens the movie through a 308.
- [ ] Build, format and all tests pass locally before the push, and in CI; OpenAPI document and types up to date.
- [ ] Docs updated.

## Open questions
- Transliteration for slugs of movies with only a Russian title (all seed movies have English titles; manual movies
  may not).
- Whether movies without an active offer get a page (default: a page without the offers, not in the sitemap).

## Result
_Filled in at the end of the iteration: what was done, deviations from the plan, decisions, follow-ups, lab numbers,
sessions (S..)._
