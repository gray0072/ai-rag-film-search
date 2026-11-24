# I26 — Person pages: directors and actors

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I26 · ← [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | todo (later: after I24, detail the tasks when the iteration starts) |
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

## Tasks (sketch)
- [ ] `Person.Slug` (the `MovieSlug` rules; name only, collisions `-2`), migration `I26_AddPersonSlugs` with backfill.
- [ ] `GET /api/people/{slug}`: name, movies as director, writer and cast (with characters), localized texts; people in
  `GET /api/catalog/sitemap`.
- [ ] Page `/people/[slug]`: H1, filmography grouped by role, links from movie credits; metadata, JSON-LD `Person`
  (`name`, `url`, links to the movies), `BreadcrumbList`; tag `person:{id}`; `people.xml` in the sitemap index;
  `noindex` below 2 movies.
- [ ] Tests (.NET unit and integration, web unit, e2e), `tools/seo-audit` covers the new pages.
- [ ] Docs: spec 03, 04, 11; handbook customer; journal row; Result.

## Out of scope
- Biographies and photos (would need TMDB person data in the import: decide when the iteration starts).

## Acceptance criteria
- [ ] A person with 2+ movies has an indexable page in three languages, listed in the sitemap; others are `noindex`.
- [ ] Audit 0 errors; build, format and all tests pass; docs updated.

## Result
_Filled in at the end of the iteration._
