# I27 — AI-assisted collections: themed landing pages, drafted by AI, published by a person

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I27 · ← [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | todo (later: after I24, detail the tasks when the iteration starts) |
| **Depends on** | I24, I08 (evaluation harness), I22 (admin pages) |
| **Parallel with** | I25, I26 (both add catalog migrations: the second to push regenerates its migration) |
| **Spec** | [11 SEO §2](../../spec/11-seo.md#2-pages), [05 Search](../../spec/05-search.md), [06 AI assistant](../../spec/06-ai-assistant.md) (prompts, untrusted data), [09 Evaluation](../../spec/09-evaluation.md) |
| **Requirements** | FR-SEO-13 |

## Goal
An admin types a theme ("time travel without action", "Swedish crime", "feel-good movies for a rainy evening"), the
system drafts a collection: members from hybrid search with query understanding, and a short intro in `en`, `ru` and
`sv` written by the chat model from the members' catalog data only. The admin reorders or removes members, edits the
texts and publishes. Published collections are indexable pages `/collections/{slug}` that answer the "kind of movie"
searches with content of the store's own.

## You will learn
Using your own retrieval to create content, not only answers; grounded generation of marketing text (facts only from
the given movies); human review as a guardrail against scaled low-quality content; evaluating a content pipeline
(member relevance, grounding of the text).

## Tasks (sketch)
- [ ] Decide where collections live (Catalog module vs a new Content module): ADR if a new module. Update spec 00
  scope: collections are editorial content, not catalog editing (that stays a non-goal).
- [ ] Domain and migration `I27_AddCollections`: collection (slug, status `draft` / `published`, theme query, prompt
  version, timestamps), translations (title, intro per locale), ordered items.
- [ ] Draft pipeline: `IMovieSearch` hybrid + `IQueryUnderstanding` on the theme → top N members; prompt
  `src/FilmSearch.AI/Prompts/collection-intro.v1.md` with structured output `{ en, ru, sv }` per JSON Schema, validate,
  retry once, fallback to an empty draft; movie data passed as untrusted text; the text may name only member movies.
- [ ] Admin endpoints and pages: create from a theme, view the draft with scores, reorder or remove members, edit the
  texts, regenerate the intro, publish and unpublish. Role `admin`.
- [ ] Public page `/collections/[slug]`: H1, intro, the movies with prices; JSON-LD `CollectionPage` + `ItemList`;
  metadata; tag `collection:{id}` (revalidated on publish and on edits); `collections.xml` in the sitemap; links from
  member movie pages and the catalog.
- [ ] Evaluation suite `--suite collections`: 10–15 themes in three languages with labelled relevant movies
  (Precision@N of the members), grounding check of the intros (no movie outside the members, no facts that the data
  does not contain), LLM judge for fluency per language; report in `evals/reports/`.
- [ ] Tests with scripted chat clients (no model), web tests of the admin pages, e2e of the public page.
- [ ] Docs: spec 00, 03, 04, 06, 09, 11; guide ch. 15 (the AI part of SEO); handbook administrator and AI engineer;
  journal row; Result with the evaluation numbers.

## Out of scope
- Publishing without a person's review; collections generated automatically on a schedule.

## Acceptance criteria
- [ ] An admin can create, edit and publish a collection; an unpublished one returns 404 publicly.
- [ ] The evaluation report shows member precision and the grounding violation rate of the intros; 0 movies outside
  the member list in published texts (checked on publish).
- [ ] Build, format and all tests pass; docs updated.

## Result
_Filled in at the end of the iteration._
