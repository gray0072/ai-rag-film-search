# 15. Being found: SEO and server rendering

> [Docs](../README.md) › [Guide](README.md) › 15. Being found

> **Status: planned** (milestone M7, iterations I23–I27). This chapter describes the problem and the design. The
> "Evidence" section is filled in when the measurement iteration [I25](../plan/iterations/I25-seo-launch-measurement.md)
> has numbers.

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
| knows the kind | "best science fiction movies", "svenska kriminalfilmer" | a genre page (later: a collection) |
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
    W[Worker<br/>TMDB import] -- revalidate tags --> N
    A --> P[(PostgreSQL)]
    W --> P
```

- **Indexed:** catalog, movie pages, genre pages (I24); later person pages (I26) and AI-assisted collections (I27).
  **Not indexed:** search results, cart, checkout, library, chat, sign-in, admin.
- **URLs:** English at the root, `/ru/…` and `/sv/…`; movies by a stable slug (`/movies/the-godfather-1972`).
- **Rendering:** public pages are server components rendered from the API and cached with tags; the Worker revalidates
  the changed movies after an import, so prices stay the database's (`FR-CAT-5`) without a rebuild. Personal state
  (cart, owned) loads in the browser, so a cached page is the same for everyone and a crawler never creates an owner.
- **Metadata and structured data:** localized titles and descriptions, canonical and `hreflang` links, Open Graph,
  `Movie` with `Offer` in JSON-LD, sitemaps with all three languages.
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

## Evidence

_Filled in by [I25](../plan/iterations/I25-seo-launch-measurement.md)._ What will be reported:

| Question | Metric | Result |
|---|---|---|
| Is every public page readable without JavaScript? | Playwright with JavaScript off: title, price, links present | _I24_ |
| Is it technically clean? | crawl of the sitemap: status codes, canonical, `hreflang`, `noindex` errors | _I25_ |
| Is it fast? | Lighthouse mobile SEO and performance; LCP, CLS (lab) | _I25_ |
| Are rich results valid? | Rich Results Test, Search Console enhancements | _I25_ |
| Is it indexed? | indexed pages per locale after 2, 4, 8 weeks | _I25_ |
| Does it bring visitors? | impressions, clicks, CTR, top queries per locale | _I25_ |
| Do AI crawlers read it? | visits per bot in the Caddy logs | _I25_ |

## Pitfalls

Collected while designing; I23–I25 add the ones met in practice.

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
  AI and published by a person.

---

**Previous:** [14. Resilience and shipping](14-resilience-and-shipping.md) · **Back to:** [Guide contents](README.md) ·
**See also:** [Spec 11 SEO](../spec/11-seo.md) · [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md) ·
[Roadmap M7](../plan/roadmap.md) · [Guide ch. 1: the business problem](01-business-problem.md)
