# ADR-0015 — Collections in a Content module, drafted by AI and published by a person

> [Docs](../README.md) › [ADRs](README.md) › ADR-0015

- **Status:** Accepted
- **Date:** 2026-11-27
- **Iteration:** I27

## Context
I27 adds themed collections (`/collections/{slug}`, FR-SEO-13): pages that answer "kind of movie" searches ("time
travel without action", "svenska dramer") with content of the store's own. An admin types a theme; the store's hybrid
search with query understanding (I07) picks the movies; the chat model drafts a title and an intro in en, ru and sv from
the catalog data of those movies; a person reviews and publishes. Two questions had to be decided: where collections
live in the modular monolith (spec 02), and how much the AI may do without a person.

Spec 00 lists editing the catalog as a non-goal: movie data comes from TMDB. Collections do not change movie data; they
are editorial text plus an ordered list of movie ids.

## Options
Where they live:
1. **In the Catalog module** (`catalog.collections`): no new module; the catalog reader could join collections and
   movies in one query. But the catalog is TMDB data with an import that owns it, and its non-goal ("no catalog
   editing") would get an exception; collection texts would sit next to imported texts with a different life (drafts,
   review, publication).
2. **A new Content module** (schema `content`, `ICollectionReader` / `ICollectionEditor` in Core): editorial content
   has its own life cycle and its own rules; it reads movies through `ICatalogReader` like the other modules. One more
   schema and registration; member rows reference catalog movies by foreign key (like cart lines), so a deleted movie
   leaves its collections.

How far the AI goes:
1. **Generate and publish automatically** (a schedule of themes, pages appear): scales, but search engines treat
   unreviewed scaled content as spam, and a wrong fact or an invented movie would go public under the store's name.
2. **AI drafts, a person publishes**: the model does the slow part (finding movies, writing three languages); a person
   reads, reorders, removes, edits and decides. The publish step checks what can be checked mechanically.

## Decision
A **Content module** (schema `content`: `collections`, `collection_translations`, `collection_items`), registered with
`AddContentModule()` / `MapContentEndpoints()`, admin endpoints in the admin group. The AI part (`ICollectionDrafter`,
implemented in `FilmSearch.AI`) only drafts: members from `IMovieSearch` (hybrid with query understanding, the same
search a visitor gets), texts from prompt `collection-intro.vN` with structured output, validated and retried once,
empty texts with the error as fallback. **Nothing is public until a person presses Publish.** Publishing, and every
edit of a published collection, checks at least three members, a title and an intro in every locale, and intros that
name no movie outside the members (the grounding check of the assistant, with the members' titles, people and the
collection's own titles as references). The slug is fixed from the first publication; changes refresh the web pages
through the revalidation endpoint (`{ collections: [slugs] }`, tag `collection:{slug}`).

## Consequences
- The catalog keeps its rule (TMDB data only); collections can grow (featured lists, hand-made lists) without touching
  it.
- A collection page needs two reads (the collection, then its movies through `ICatalogReader`); both are cached by the
  web app, so this costs nothing per visit.
- The grounding check sees bold and quoted titles only (the prompt asks for bold); a title an admin writes without
  markup is not checked. The evaluation (`--suite collections`) measures the model's violations and an LLM judge looks
  for unsupported facts; a person is still the last check.
- Reversing: the module is self-contained; dropping it removes three tables, the endpoints, two web routes and the
  sitemap file.

---

**See also:** [I27 plan](../plan/iterations/I27-ai-collections.md) · [Spec 11 SEO](../spec/11-seo.md) ·
[Spec 06 AI](../spec/06-ai-assistant.md) · [ADR-0014](0014-nextjs-web-app-for-seo.md)
