# I27 — AI-assisted collections: themed landing pages, drafted by AI, published by a person

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I27 · ← [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | done |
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

## Tasks
- [x] Where collections live: a new **Content** module (schema `content`), [ADR-0015](../../adr/0015-collections-in-a-content-module.md);
  spec 00 scope: collections are editorial content, not catalog editing; publishing without review is a non-goal.
- [x] Domain and migration `I27_AddCollections`: `collections` (slug, status, theme, prompt id, last generation
  error, timestamps, first publication), `collection_translations` (title, intro per locale), `collection_items`
  (position, search score; FK to catalog movies).
- [x] Draft pipeline `ICollectionDrafter` (`FilmSearch.AI/Collections`): hybrid search with query understanding on the
  theme → the best 12 movies with an offer; prompt `collection-intro.v1` with structured output `{ en, ru, sv: { title,
  intro } }`, validated (lengths, grounding: no bold or quoted title outside the members), one retry with the errors,
  fallback to empty texts with the error; movie data as JSON in the user message (untrusted).
- [x] Admin endpoints (`/api/admin/collections`: list, draft, get, save, write texts again, publish, unpublish, delete)
  and pages (`/admin/collections`, `/admin/collections/{id}`: members with scores, reorder, remove, texts per locale with
  a preview, slug until the first publication, problems next to the fields). Role `admin`.
- [x] Public page `/collections/[slug]` (ISR): H1, intro (bold titles as text, no HTML), the movies with prices;
  `CollectionPage` + `ItemList` and `BreadcrumbList` JSON-LD; metadata; tags `collection:{slug}` (expired at once on
  changes), `collections`, `movies`; `collections.xml` in the sitemap; links on the first catalog page and on member
  movie pages; the audit tool knows the page kind.
- [x] Evaluation suite `--suite collections`: 15 themes (5 per language) with rule-made labels from the seed,
  precision of the members (and its ceiling), grounding violations, language of the intros, LLM judge (off-topic
  members, fluency per language, unsupported claims); report in `evals/reports/`.
- [x] Tests with scripted chat clients (integration: life cycle, fallback and retry, auth and validation; unit:
  validator, grounding, slugs, notifier, eval dataset and judge), web tests of the public and admin pages, `e2e:ssr` of
  the public page and the sitemap.
- [x] Docs: spec 00, 01, 03, 04, 06, 09, 11; ADR-0015; guide ch. 15 (the AI part of SEO); handbook administrator and AI
  engineer; journal row; AGENTS.md; Result with the evaluation numbers.

## Out of scope
- Publishing without a person's review; collections generated automatically on a schedule.

## Acceptance criteria
- [x] An admin can create, edit and publish a collection; an unpublished one returns 404 publicly.
- [x] The evaluation report shows member precision and the grounding violation rate of the intros; 0 movies outside
  the member list in published texts (checked on publish).
- [x] Build, format and all tests pass; docs updated.

## Result

Done in one session ([S34](../../prompts/sessions/2026-11-27_S34_ai-collections.md), 2026-11-27).

**What was done**
- **Content module** ([ADR-0015](../../adr/0015-collections-in-a-content-module.md)): schema `content` with
  `collections`, `collection_translations`, `collection_items` (migration `I27_AddCollections`; members reference
  catalog movies by FK, cascade). Core interfaces `ICollectionReader` (public), `ICollectionEditor` (admin),
  `ICollectionDrafter` (AI), `IContentChangeNotifier` (web revalidation); `AddContentModule()` /
  `MapContentEndpoints()`, the admin endpoints inside the admin group.
- **Drafter** (`FilmSearch.AI/Collections`): members from `IMovieSearch` hybrid with query understanding (the best 12
  of 30 results with an active offer); texts from `collection-intro.v1` with structured output `{ en, ru, sv: { title,
  intro } }`, temperature 0.3, the members' catalog data as JSON in the user message; validation of lengths and
  grounding (the assistant's `GroundingCheck`: bold or quoted titles must be members in any language, their people or
  the collection's own titles), one retry with the errors, then empty texts and `IntroError`.
- **Editor rules**: slug from the English title (the theme without one), follows rewritten texts and admin edits until
  the first publication, then fixed; publish (and every edit while published) needs ≥ 3 members, a title and an intro
  per locale and grounded intros, errors by field; texts of a published collection are not rewritten by the model.
  Publish, edits while published, unpublish and delete send `{ collections: [slugs] }` to the web app.
- **API**: `GET /api/collections` (`movieId`, `limit`), `GET /api/collections/{slug}` (drafts 404),
  `GET /api/catalog/sitemap/collections`; admin `GET/POST /api/admin/collections`, `GET/PUT/DELETE …/{id}`,
  `POST …/{id}/texts`, `…/publish`, `…/unpublish`.
- **Web**: `/collections/[slug]` (ISR; H1, intro with bold titles as text nodes, movies with prices; metadata,
  `CollectionPage` + `ItemList`, `BreadcrumbList`), tags `collection:{slug}` (expired at once), `collections`, `movies`;
  `collections.xml` in the sitemap index; collection links on the first page of the plain catalog and on member movie
  pages; admin pages `/admin/collections` (draft from a theme, list) and `/admin/collections/{id}` (members with scores,
  move / remove, texts per locale with a preview, slug, save, write texts again, publish / unpublish, delete). Texts in
  en, ru, sv. The SEO audit tool knows collection pages.
- **Evaluation**: `--suite collections` with `collections.golden.jsonl` (15 themes, 5 per language, labels made by
  explicit rules over the seed), judge prompt `collection-judge.v1`, report with precision (and ceiling), judged
  precision, grounding violations, language and the judge's fluency and unsupported claims. `CollectionTexts` keeps the
  reasons of rejected answers (`RejectedAnswers`) so the suite can count grounding violations of the model.

**Numbers** (judge `openai/gpt-6-luna`; the members are the same in both runs)

| | Gemma 4 E4B (local) | DeepSeek V4.1 Flash (OpenRouter) |
|---|---|---|
| Member precision (labels) / ceiling | 85% / 93% | 85% / 93% |
| Judged precision | 85% | 86% |
| Texts valid / retries | 15 of 15 / 27% (3 cut answers that repeated until the limit, 1 grounding) | 15 of 15 / 13% |
| Grounding violations of the model / left in final texts | 7% / **0** | 7% / **0** |
| Intros in the right language | 100% | 100% |
| Fluency en / ru / sv (1–5) | 5.00 / 3.93 / 2.80 | 5.00 / 4.47 / 4.07 |
| Unsupported claims per run | 3.27 | 1.20 |
| Texts p50 | 23 s | 4.5 s |

Reports: [Gemma](../../../evals/reports/2026-11-27_collections_gemma-4-e4b.md), [DeepSeek](../../../evals/reports/2026-11-27_collections_deepseek-v4.1-flash.md). Tests: .NET 617 (+20), web 138 unit (+13), 31 server rendering e2e (+3).

**Deviations**
- Cache tag `collection:{slug}` instead of `collection:{id}` (spec 11 planned the id): the page is loaded by slug, a
  published slug never changes, and the tag must be known before the response arrives (movies need two calls for
  that). The revalidation body carries slugs.
- "Write the texts again" is for drafts only; a published collection changes by checked edits (unpublish to rewrite).
- Publishing needs 3 members (thin pages) and all three languages; the plan did not say.
- The labels of the dataset come from rules over the seed (keywords, genres, language) written next to each case,
  not from hand labelling: reproducible, but they miss fitting movies, so the judge's precision is reported too.

**Decisions**
- A new module rather than the Catalog (ADR-0015): the catalog stays TMDB data; collections are editorial content.
- Local Gemma stays the default writer for development; for texts to publish the stronger profile is worth cents per
  collection (`Collections:ChatProfile=openrouter`; the demo's active chat profile is OpenRouter already).
- `CA1711` allows the suffix `Collection` (`.editorconfig`): a collection of movies is the domain term.

**Follow-ups**
- Query understanding: "советское кино" got no `language: ru` filter, so Hollywood classics filled the list (67%);
  a QU prompt v3 could map nationalities to original languages.
- A score cut-off instead of a fixed 12 for narrow themes (5 ghost horror movies in the catalog → 7 near misses).
- Prompt `collection-intro.v2`: no statements about "all these films" (most unsupported claims), plain titles; a lower
  output limit against the repetition of the local model.
- The grounding heuristic misses short inflected Russian titles («Моего соседа Тоторо» for «Мой сосед Тоторо») and
  real titles the catalog lacks («Och tranor flyger»): both cost a retry, none got through.
- Rich Results Test and Search Console data for collection pages: I25 on the public demo.
