# I26 — Person pages: directors and actors

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I26 · ← [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | done |
| **Depends on** | I24 |
| **Parallel with** | I25, I27 (both add catalog migrations: the second to push regenerates its migration) |
| **Spec** | [11 SEO §2](../../spec/11-seo.md#2-pages), [03 Catalog](../../spec/03-domain-model.md#catalog) |
| **Requirements** | FR-SEO-12 |

## Goal
Every director and actor of the catalog has a page `/people/{slug}` (in `en`, `ru`, `sv`) with their movies, so
searches like "films by Christopher Nolan" can land on the store. Pages of people with fewer than 2 movies are
`noindex` (thin content).

## You will learn
Programmatic landing pages and the thin-content line; reusing the slug, metadata, JSON-LD and sitemap machinery of
I24 for a second entity.

## Tasks
- [x] `Person.Slug` (the `MovieSlug` rules; name only, collisions `-2`), migration `I26_AddPersonSlugs` with backfill.
- [x] `GET /api/people/{slug}`: name, movies as director, writer and cast (with characters), localized texts; people in
  the sitemap data (`GET /api/catalog/sitemap/people`, see deviations).
- [x] Page `/people/[slug]`: H1, filmography grouped by role, links from movie credits; metadata, JSON-LD `Person`
  (`name`, `url`, links to the movies), `BreadcrumbList`; `people-{n}.xml` in the sitemap index; `noindex` below 2
  movies. (Cache tag: `movies`, not `person:{id}`, see deviations.)
- [x] Tests (.NET unit and integration, web unit, e2e), `tools/seo-audit` covers the new pages.
- [x] Docs: spec 01, 03, 04, 11; guide ch. 15; handbook customer; AGENTS.md; journal row; Result.

## Out of scope
- Biographies and photos (would need TMDB person data in the import). Decided at the start: not now. The page is a
  filmography; the TMDB profile is linked as `sameAs` in the JSON-LD, so search engines can join the entity.

## Acceptance criteria
- [x] A person with 2+ movies has an indexable page in three languages, listed in the sitemap; others are `noindex`.
- [x] Audit 0 errors; build, format and all tests pass; docs updated.

## Result

Done in one session ([S33](../../prompts/sessions/2026-11-26_S33_people-pages.md), 2026-11-26). No deployment and no
public URL (owner): everything was checked locally, the audit against the compose stack of the load tests (I28) with
indexing switched on.

**What was done**
- **Slugs**: `PersonSlug` in Core (the words of `MovieSlug`, which now has an internal `Words` method shared by both,
  no year, fallback `person`). `CatalogWriter` gives new people the first free slug of their name (`-2`, `-3`) under
  the upsert lock: the batch reads the taken slugs of the new names once, then numbers in memory. A slug never changes,
  also when TMDB renames the person. Migration `I26_AddPersonSlugs`: nullable column, unique index, a backfill in id
  order (Guid v7 = creation order) through a temporary SQL function (a frozen copy of the rules, like I24), `NOT NULL`.
- **API**: `PersonItem` / `CastItem` in `MovieDetails` carry `slug`. `GET /api/people/{slug}` returns
  `PersonDetails` (`movieCount` per distinct movie; `directed`, `written`, `cast` as `{ movie: MovieSummary,
  character }`, newest first). `GET /api/catalog/sitemap/people`: people with `PersonDetails.MinIndexedMovies` (2)
  or more movies, `updatedAt` = the newest `updatedAt` of their movies.
- **Web**: `/people/[slug]` (ISR like movie pages; `src/views/PersonPage.tsx`: breadcrumbs, H1, intro, sections
  Director / Writer / Actor with the character under the card), `personMetadata` (title `{name} movies — buy or rent
  online | FilmSearch`, description with the three newest movies, poster of the newest as image, `noindex, follow`
  below 2 movies, a colliding name gets its newest movie: `Karl Berg (Beta)`), `personJsonLd` (`ProfilePage` →
  `Person` with `sameAs` TMDB, `ItemList` of the movies) and `BreadcrumbList`; the movie page links every credit to
  the person page and its `Movie` JSON-LD gives `director` / `actor` a `url`; `/sitemaps/people-{n}.xml` and its
  entries in `/sitemap.xml`. Texts in `en`, `ru`, `sv` (`person.*`, `seo.person.*`).
- **Stub API of `e2e:ssr`**: the recorded movies got credit slugs (patched with the slug rules, not re-recorded: the
  API shape changed only by this field); person pages are built from the recorded credits, `api-error-person` answers
  500.
- **Audit tool**: person pages are a page kind (JSON-LD `ProfilePage` / `Person` / `ItemList` / `BreadcrumbList`),
  `--limit` applies to movies and people each, spot checks for a 404 person and for the `noindex` of a thin person
  page (a credit of a movie that is not in the sitemap).

**Numbers**
- Seed: 8957 people, **1841** with 2 or more movies (indexable, 5523 pages in three languages), 188 with 5 or more.
  The backfill on the load test database (8957 people) gave 8957 unique slugs, 6 of them numbered.
- `tools/seo-audit` on the load test stack (profile L limits, AI stub, `SEO_ALLOW_INDEXING=true`,
  `PUBLIC_URL=https://localhost:8443`): 2860 sitemap URLs, 8580 pages (catalog 3, genre 54, movie 3000, person 5523),
  18 spot checks: **0 errors, 0 warnings** on the first run, 210 s
  ([report](../../../evals/reports/2026-11-26_I26_seo-audit.md)).
- Tests: .NET 597 (+18); web 125 unit (+5: the person page, its metadata and JSON-LD), 28 server rendering e2e (+3).

**Deviations**
- People in the sitemap come from their own endpoint `GET /api/catalog/sitemap/people` instead of a field of
  `GET /api/catalog/sitemap`: people are paged independently of movies (a 10 000-URL file each), and one sitemap file
  should not load both lists.
- No `person:{id}` cache tag (spec 11 §4 planned one): nothing changes a person alone; a new name or new credits arrive
  with an import of their movies, which marks `movies` stale, and the person response is cached under `movies`.
- File names `people-{n}.xml` instead of `people.xml`, like the movie files.
- JSON-LD `ProfilePage` with the `Person` as `mainEntity` instead of a bare `Person`: schema.org has no property from a
  person to the movies; the page's `ItemList` carries the links, and the movies' `director` / `actor` point back.

**Decisions**
- The index line is 2 distinct movies (a director who also wrote a movie counts once). The API (`MinIndexedMovies`)
  and the web (`minIndexedPersonMovies`) hold the same number; the sitemap filter is in SQL, the `noindex` in the page.
- Person names are not translated (TMDB gives one name); the page texts and the movie titles are localized.

**Follow-ups**
- Biographies and photos need TMDB person data (`/person/{id}`) in the import: a later iteration if the pages earn
  impressions (I25 measures them).
- Rich Results Test and Search Console for the new pages: I25 on the public demo.
