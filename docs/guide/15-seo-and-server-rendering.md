# 15. Being found: SEO and server rendering

> [Docs](../README.md) › [Guide](README.md) › 15. Being found

> **Status:** milestone M7. Server rendering (I23), the SEO features (I24), person pages (I26) and AI-assisted
> collections (I27) are built; the lab numbers are in "Evidence". Indexing, traffic and field data come with the
> measurement iteration [I25](../plan/iterations/I25-seo-launch-measurement.md) on the public demo.

Chapters 1–14 made the store good at finding movies for a customer who is already in it. This chapter is about the
step before: a person who does not know the store exists, types "movie about time travel without action" into Google or
asks ChatGPT "what to watch tonight like Before Sunrise", and should land on a FilmSearch page.

## The business problem

A store gets visitors three ways: they know it (direct), someone pays to send them (ads), or a search engine sends them
for free (organic). For a small store the first is close to zero and the second costs money per click. Organic search
is the only channel that grows without a budget, and for a movie store it is a natural one: people search for movies
all the time, by title ("the godfather 1972"), by kind ("swedish crime movies"), by genre and by language.

FilmSearch as built in M1–M6 is invisible to that channel. Its web app is a single-page app: every URL returns the same
almost empty HTML, the language lives in the browser's storage, and movie URLs are GUIDs. A search engine that indexes
it sees one English page called "FilmSearch" a thousand times.

The second reason is new and specific to AI products. People increasingly ask an assistant (ChatGPT, Perplexity,
Gemini, Claude) instead of a search engine. Those assistants answer from pages their crawlers fetched, and **their
crawlers do not run JavaScript**. A store whose pages exist only after JavaScript runs cannot be cited. Being readable
by machines is now part of being found, sometimes called GEO, generative engine optimization.

| The person… | Searches for | Should land on |
|---|---|---|
| knows the movie | "inception 2010 rent", "начало фильм купить" | the movie page, in their language |
| knows the kind | "best science fiction movies", "svenska kriminalfilmer" | a genre page or a collection (I27) |
| knows a person | "films by Christopher Nolan" | a person page (I26) |
| asks an assistant | "what to watch like Before Sunrise" | a movie or collection page cited as a source |

What success means here is defined in [spec 11 §10](../spec/11-seo.md#10-measurement): first technical correctness
(every page that should be found is crawlable, rendered, in the right language, without errors), then outcomes (pages
indexed, impressions, clicks), which a pet project can observe but not promise.

## Theory

### How a search engine reads a page
Crawl (fetch the URL) → render (for Google, a second, later pass runs JavaScript) → index (store the text, links,
language, structured data) → rank (match queries). Each step can fail silently:

- **Crawl:** URLs nobody links to and no sitemap lists are never fetched. Private areas should be closed in
  `robots.txt`, but a closed URL cannot show its `noindex` either.
- **Render:** JavaScript rendering is deferred and budgeted. Content that appears only after several API calls may be
  missed. Bing, social preview bots and AI crawlers mostly skip this step.
- **Index:** duplicates are folded into one canonical URL; "soft 404" pages (a "not found" text with status 200) are
  dropped and waste crawl budget; a page in three languages needs three URLs and `hreflang` links between them.
- **Rank:** relevance of the text, links, page experience (Core Web Vitals), and how the result looks (title,
  description, rich results from structured data).

### Rendering strategies
| Strategy | HTML comes from | Good for | Cost |
|---|---|---|---|
| Client-side rendering (CSR, a SPA) | JavaScript in the browser | apps behind a sign-in | invisible to most crawlers |
| Server-side rendering (SSR) | the server, per request | personal or fast-changing pages | a server, work per request |
| Static generation (SSG) | the build | docs, rarely changing pages | stale between builds |
| Incremental regeneration (ISR, cached SSR) | the server, cached and refreshed by time or event | catalogs: many pages, few changes | a cache to invalidate |

Most real products mix them per route. A store's public catalog wants cached server rendering; its cart and chat stay
client-rendered.

### Languages
One URL per language (`/ru/movies/…`), `hreflang` alternates between them, and **no automatic redirect by browser
language**: crawlers usually send no language and would only ever see one version.

### Faceted navigation
A catalog with filters and sorts can produce millions of URLs that show the same movies. Index the useful landing pages
(a genre), mark the rest `noindex` or canonicalize them, and never index internal search results.

### Structured data
JSON-LD with schema.org types (`Movie`, `Offer`, `BreadcrumbList`) tells machines what the page is about: the title,
year, director, the price and availability. Search engines use it for rich results, and AI systems for facts. Two
rules: it must match what the page shows, and ratings must be the site's own.

## What FilmSearch does

Full rules: [spec 11](../spec/11-seo.md). In short:

```mermaid
flowchart LR
    B[Browser or crawler] --> C[Caddy<br/>TLS, routing]
    C -- pages --> N[Next.js server<br/>public pages: server-rendered, cached<br/>app pages: client components]
    C -- /api, SSE --> A[FilmSearch.Api]
    N -- REST, server side, anonymous --> A
    W[Worker<br/>TMDB import] -- POST /internal/revalidate --> N
    A --> P[(PostgreSQL)]
    W --> P
```

- **Indexed:** catalog, movie pages, genre pages (I24), person pages with at least two movies (I26: fewer is thin
  content, `noindex`), published collections (I27).
  **Not indexed:** search results, cart, checkout, library, chat, sign-in, admin.
- **URLs:** English at the root, `/ru/…` and `/sv/…`; movies by a stable slug (`/movies/the-godfather-1972`).
- **Rendering:** public pages are server components rendered from the API. The API responses are cached for at most
  an hour under tags (`catalog`, `movies`, `movie:{id}`); movie pages are rendered on their first request and then
  served from the cache (ISR). After an import the Worker calls the web app with the changed movie ids: their pages
  are fresh on the next request, lists one request later (stale-while-revalidate), so prices stay the database's
  (`FR-CAT-5`) without a rebuild. Personal state (cart, owned) loads in the browser, so a cached page is the same for
  everyone and a crawler never creates an owner.
- **Slugs:** made once from the English title and year (Cyrillic transliterated, `-2` for a second movie with the same
  title and year), never changed; the old id URLs answer 308.
- **Metadata and structured data:** localized titles (fitted to 65 characters) and descriptions, canonical and
  `hreflang` links, Open Graph and a Twitter card, `Movie` with one `Offer` per active offer and `BreadcrumbList` in
  JSON-LD, `CollectionPage` on genre pages, a sitemap index with all three languages as alternates.
- **Genre pages** (`/genres/drama`): a localized intro, the genre's movies by popularity with real pagination links,
  the other genres; the catalog filtered by one genre points its canonical there.
- **Audit:** [tools/seo-audit](../../tools/seo-audit/README.md) crawls the sitemap like a search engine and checks all
  of the above, including that the JSON-LD prices equal the API's.
- **Indexing is off by default** and switched on only for the public demo.

## Why

The decision and its seven alternatives are in [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md). The short version:

- Injecting meta tags into the SPA shell fixes previews but not content, so AI crawlers still see nothing.
- Static generation fights the Worker: the catalog changes by import, not by deploy.
- React Router framework mode was the cheapest real option; Next.js won on tag-based revalidation (which matches how
  the catalog changes), mature SEO APIs, and the owner's goal to learn it. The price is a rewrite of the routing layer,
  planned as its own iteration (I23) before any SEO feature (I24).

The AI connection runs both ways: server-rendered pages make the store citable by AI answer engines, and the store's
own AI (hybrid search, I07) can draft collection pages that a person reviews before publishing (I27).

## The AI part: collections (I27)

A genre page answers "drama movies"; nobody searches for that. People search for a kind of movie: "time travel without
action", "japanska animerade filmer", "фильмы про космос". A collection is a page for one such theme, and the store
already has the two tools to make one: retrieval that understands the theme (hybrid search with query understanding,
chapters 6–7) and a model that writes in three languages. I27 uses them to **create content, not only answers**:

1. An admin types a theme. The drafter runs the visitor's own search on it and keeps the best twelve movies that can
   be bought or rented. The scores stay with the draft, so the admin sees why a movie is there.
2. The model writes a title and a two-paragraph intro in en, ru and sv from the catalog data of those movies only
   (prompt `collection-intro.v1`, structured output). The data goes in the user message as JSON: it is untrusted
   text, as in the assistant.
3. **Grounded generation** is checked, not hoped for: a title in bold that is not a member is an error the model gets
   back for one more try; after that the draft keeps empty texts and the error. The same check runs again on publish
   and on every edit of a published collection.
4. **A person publishes.** Search engines treat unreviewed scaled content as spam, and a model can still state a fact
   the data does not contain. The admin reorders, removes, edits and decides; nothing is public before that
   ([ADR-0015](../adr/0015-collections-in-a-content-module.md)).

**Evaluating a content pipeline** has two halves. Member relevance: precision against labels made by a rule over the
seed (keywords, genres, language), which is reproducible but misses fitting movies without the keyword, so an LLM judge
gives a second number. Text quality: the grounding violations of the model (answers that named another movie), the
language of each intro, and the judge's fluency per language and unsupported claims.

First numbers (15 themes, [Gemma report](../../evals/reports/2026-11-27_collections_gemma-4-e4b.md),
[DeepSeek report](../../evals/reports/2026-11-27_collections_deepseek-v4.1-flash.md)): 85% of the members are in the
labels (the labels allow 93%), the judge accepts 85%; no final text names a movie outside its members (one answer in
fifteen tried and was sent back). The writer matters for the text, not for the members: the local Gemma 4 E4B writes
fluent English but stiff Swedish (fluency 2.8 of 5) and 3.3 statements per draft that the data does not hold;
DeepSeek V4.1 Flash on OpenRouter 4.1 and 1.2, in a fifth of the time. Retrieval decides the members: where query
understanding missed a filter ("советское кино" without `language: ru`) the list filled with Hollywood classics, which
is what the review step is for.

## Evidence

Lab numbers from I24 (the compose stack on a laptop, [I24 result](../plan/iterations/I24-seo-features.md#result));
the rest is filled in by [I25](../plan/iterations/I25-seo-launch-measurement.md).

| Question | Metric | Result |
|---|---|---|
| Is every public page readable without JavaScript? | Playwright with JavaScript off: title, price, links, metadata, JSON-LD present | yes: 25 server rendering tests (`e2e/ssr`) |
| Is it technically clean? | crawl of the sitemap: status codes, canonical, `hreflang`, `noindex` errors | 0 errors on 3057 pages (1019 URLs × 3 languages) and 16 spot checks ([report](../../evals/reports/2026-11-24_I24_seo-audit.md)); demo: _I25_ |
| Is it fast? | Lighthouse mobile SEO and performance; LCP, CLS (lab) | SEO 100 on catalog, movie and genre pages; performance 92 / 88–95 / 82–83, CLS ≤ 0.003; demo: _I25_ |
| Are rich results valid? | Rich Results Test, Search Console enhancements | _I25_ |
| Is it indexed? | indexed pages per locale after 2, 4, 8 weeks | _I25_ |
| Does it bring visitors? | impressions, clicks, CTR, top queries per locale | _I25_ |
| Do AI crawlers read it? | visits per bot in the Caddy logs | _I25_ |

## Pitfalls

Collected while designing; I23–I25 add the ones met in practice (marked with the iteration).

- **Soft 404.** A SPA answers 200 for everything. Unknown movies must return a real 404.
- **Redirecting by browser language.** Crawlers see one language; the other two are never indexed.
- **Indexing internal search and filter combinations.** Thousands of thin, duplicate URLs that dilute the useful ones.
- **Personal data in a cached page.** One visitor's cart badge served to everyone, or a cache that never hits. Keep
  public pages anonymous.
- **Bots creating owners.** Server rendering that forwards or sets the owner cookie fills the owner table with crawlers.
- **TMDB ratings as `aggregateRating`.** Not the store's own reviews; it breaks the rich result rules.
- **`</script>` in movie data.** JSON-LD built by string concatenation is an injection point.
- **A staging site in the index.** Indexing must be opt-in per environment.
- **Duplicate descriptions.** TMDB overviews are on TMDB and IMDb too, and the original ranks first. Translations, genre
  intros and reviewed collections are what make the pages the store's own.
- **Mass AI-generated pages.** Search engines treat unreviewed scaled content as spam. Collections in I27 are drafted by
  AI and published by a person, and the publish step checks that the texts name only member movies.
- **Metadata streamed into the body (I24).** Next.js streams `generateMetadata` of dynamic pages into `<body>` for
  clients it does not know as bots; crawlers outside its list, link previews and an audit without JavaScript then miss
  title and canonical in `<head>`. `htmlLimitedBots: /.*/` makes metadata blocking for everyone.
- **A redirect from a cached page (I24).** Next.js 16.4 sent the `Location` header twice when an ISR page redirected
  on a cache miss; the 308 from old id URLs moved into the proxy.
- **One tag for everything (I24).** Expiring a tag that every movie page uses (`movies`) at once made every page wait
  for the API on its next request, and answer 503 while the API was down. Only the changed movies expire at once; the
  lists are marked stale and refresh in the background.
- **The same title in three languages (I24).** A movie whose name is not translated got the same short title in every
  language when the localized template was too long; and two different movies were both "The Odyssey (2026)". The
  short templates are localized, and a slug with a collision suffix adds the director to the title.
- **Heavy islands (I24).** The header's assistant drawer pulled the Markdown renderer into every public page, and the
  texts of all three languages were bundled. The chat panel now loads when the drawer opens, and the browser gets only
  the texts of the page's language: a fifth less JavaScript on a movie page (309 → 245 KB gzip).

---

**Previous:** [14. Resilience and shipping](14-resilience-and-shipping.md) · **Back to:** [Guide contents](README.md) ·
**See also:** [Spec 11 SEO](../spec/11-seo.md) · [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md) ·
[Roadmap M7](../plan/roadmap.md) · [Guide ch. 1: the business problem](01-business-problem.md)
