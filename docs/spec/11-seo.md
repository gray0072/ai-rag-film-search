# 11 — SEO: indexable pages, URLs, rendering, structured data

> [Docs](../README.md) › [Spec](00-overview.md) › 11 — SEO

Status: milestone M7. **I23 done** (server rendering, locale URLs, `noindex` of app pages, indexing guard); **I24 done** (slugs, metadata, JSON-LD, sitemaps, genre pages, caching with revalidation, audit tool); I26 done (person pages); **I27 done** (collections, [ADR-0015](../adr/0015-collections-in-a-content-module.md)); I25 in progress. Decision: [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md).
Why the store needs it: [guide ch. 15](../guide/15-seo-and-server-rendering.md). Requirements: `FR-SEO-*` and `NFR-12`
in [spec 01](01-requirements.md#seo-seo).

## 1. Goals

1. A visitor who searches Google, Bing or an AI answer engine for a movie, a kind of movie or a genre in English,
   Russian or Swedish can land on the store's page for it.
2. Every page that should be found has its content, prices and links in the HTML the server sends, in the right
   language, with a URL of its own.
3. Pages that should not be found (personal, transactional, internal search) are kept out of the index.
4. Nothing of this changes the customer's experience or the API contract for other clients.

Not goals: paid search, link building, a blog, AMP.

## 2. Pages

| Page | URL (English; `/ru`, `/sv` prefixes for the others) | Indexed | From |
|---|---|---|---|
| Catalog, first page | `/` | yes | I23 |
| Catalog, later pages | `/?page=N` | yes, canonical to itself | I23 |
| Catalog with filters or a sort | `/?genres=…&sort=…` | `noindex, follow`; a single genre and nothing else (but `page`) → canonical `/genres/{slug}` instead of `noindex` (the two signals contradict each other) | I23 (noindex), I24 (canonical) |
| Movie | `/movies/{slug}`; `/movies/{id}` answers 308 to it | yes; a movie without an active offer keeps its page (without offers) but leaves the sitemap | I23 (rendering), I24 (slug, metadata, JSON-LD) |
| Genre | `/genres/{slug}`, `?page=N` (a page past the last one: 404) | yes | I24 |
| Person (director, writer, actor) | `/people/{slug}` (unknown: 404) | yes when the person has at least 2 movies in the catalog (counted once per movie), else `noindex, follow` (thin content) and not in the sitemap | I26 |
| Collection | `/collections/{slug}` (a draft or unknown slug: 404) | yes when published (only a person publishes, ADR-0015); linked from the first page of the catalog and from its movies' pages | I27 |
| Search | `/search?q=…` | `noindex, follow` (search engines do not want internal search results) | I23 |
| Cart, checkout, library, chat, sign-in, registration, admin | `/cart`, `/checkout/*`, `/library`, `/chat/*`, `/login`, `/register`, `/admin/*` | `noindex`, disallowed in `robots.txt` | I23 |
| Not found | any unknown URL | HTTP 404 | I23 |

Notes: a 404 answers with the status and `noindex`, but Next.js sends a minimal HTML document for it (the root layout
is below the `[locale]` segment) and the browser draws the not-found page; crawlers and the audit go by the status
(checked in I24: Googlebot drops a 404 URL whatever its body). Pagination of the catalog, the genre pages and search is
real links (`<a href="?page=2" rel="next">`), so crawlers find the later pages without JavaScript.

## 3. URLs and languages

- **Locale in the path, English at the root:** `/movies/the-godfather-1972`, `/ru/movies/the-godfather-1972`,
  `/sv/movies/the-godfather-1972`. `/en/…` answers 308 to the form without a prefix. An unknown prefix is a 404.
- **No redirect by browser language** or IP: a crawler sends no language and would see only one. `/` redirects to
  `/ru` or `/sv` only when the visitor chose that language in the switcher (cookie `filmsearch-locale`). The switcher
  navigates to the same page in the other locale.
- The API locale follows the URL: server rendering sends `Accept-Language` of the page's locale.
- **Slugs** (I24): lower-case ASCII, words joined by `-`, from the English title and the year (`the-godfather-1972`,
  `amelie-2001`); a collision gets `-2`, `-3`. A slug is assigned once and never changes, also when the title changes.
  One slug for all locales. Cyrillic is transliterated (`stalker-1979`), accents dropped (`amelie-2001`), apostrophes
  removed (`schindlers-list-1993`); a title without Latin letters after that becomes `movie-{year}`. Old URLs
  `/movies/{id}` (chat history, bookmarks) answer 308 to the slug URL in the same language; the proxy does it, not the
  page (Next.js 16.4 sends `Location` twice when a cached page redirects on a cache miss). Genres already have slugs
  (spec 03).
- **Person slugs** (I26): the name with the same rules, no year (`christopher-nolan`, `andrey-tarkovskiy`); a name
  without Latin letters becomes `person`. Collisions (two people of the same name) get `-2`, `-3` in order of creation;
  assigned once, never changed when TMDB renames the person.
- Query parameters other than `page` never make a URL indexable.
- Trailing slashes are removed (308).

## 4. Rendering and caching per route

| Route | Rendering | Cached | Revalidated |
|---|---|---|---|
| `/`, `/?page=N` | server, dynamic (query string) | API responses | tags `catalog`, `movies`; at most 1 h old |
| `/?…filters` | server, dynamic | API responses | same |
| `/movies/{slug}` | server, ISR (rendered on the first request, then cached) | page and API responses | tags `movie:{id}`, `catalog` (details), `movies` (slug lookup, similar movies); at most 1 h old |
| `/genres/{slug}` | server, dynamic (`?page`) | API responses | tags `catalog`, `movies`, `genres`; at most 1 h old |
| `/people/{slug}` | server, ISR | page and API response | tags `movies`, `catalog` (a person changes only with an import of their movies, which marks `movies` stale; no `person:{id}` tag); at most 1 h old |
| `/collections/{slug}` | server, ISR | page and API response | tags `collection:{slug}` (a published slug never changes), `collections`, `movies` (members and prices), `catalog`; at most 1 h old |
| Search, cart, checkout, library, chat, auth, admin | client components in a server-rendered layout | no | — |

Rules:
- **Public pages are anonymous.** Server rendering never reads or forwards cookies and never creates an owner. State
  of the visitor (cart badge, "in cart", "owned", the user menu) loads in the browser after hydration.
- **Data only through the API** (`openapi-fetch` with the internal base URL `Web:ApiInternalUrl`), never from the
  database. Server rendering never calls rate-limited endpoints (search, chat).
- **Caching** (I24): server rendering reads the API through Next.js's data cache (`fetch` with `next.revalidate` 3600
  and tags, `src/server/api.ts`). Every response carries `catalog`; lists, slug lookups and similar movies `movies`;
  the details of a movie `movie:{id}`; the genre list `genres`. The movie page looks up the slug's id first (cached
  under `movies`) and then loads the details by id, so a changed movie refreshes its own page only. Only 200 responses
  are stored. In development (`next dev`) pages are rendered per request anyway.
- **Freshness** (`FR-SEO-10`): after a TMDB import, a seed load or a reindex the Worker (or the API, for the seed) calls
  `POST /internal/revalidate` of the web app with `{ movies: [ids] }` (tags `movies` and `movie:{id}`) or
  `{ catalog: true }` (tag `catalog`); after a collection is published, edited while published, unpublished or deleted
  the API sends `{ collections: [slugs] }` (tags `collection:{slug}`, expired at once, and `collections`, stale: the
  links on catalog and movie pages and the sitemap) (I27); the endpoint needs the shared secret `Web:RevalidateSecret` as a bearer token
  and expires the tags at once (`revalidateTag(tag, { expire: 0 })`), so the next request renders fresh data. A failed
  call is logged and counted and does not fail the job; the 1-hour limit catches it. Caddy answers 404 for
  `/internal/*` from outside.
- Errors (5xx from the API) are not cached. Next.js can only answer 500 for a page that failed to render (the error
  boundary with a retry button); Caddy turns a 500 of the web app into **503 with `Retry-After: 120`**, keeping the
  body. A page that is already cached keeps being served while the API is down.
- The browser calls `/api` directly through Caddy; Next.js never proxies the chat stream in production.

## 5. Metadata

Every indexable page has, in its locale:

| Element | Movie page | Genre page | Catalog |
|---|---|---|---|
| `<title>` | `{title} ({year}) — buy or rent online \| FilmSearch` | `{genre} movies — buy or rent online \| FilmSearch` | `Movies to buy or rent online \| FilmSearch` |
| `meta description` | overview, cut at a word boundary to ≤ 155 characters | the genre's intro, ≤ 155 | fixed text |
| `link rel=canonical` | the page's own URL without parameters | own URL with `page` > 1 | own URL with `page` > 1 |
| `link rel=alternate hreflang` | `en`, `ru`, `sv` and `x-default` (= English) | same | same |
| Open Graph | `og:type=video.movie`, title, description, `og:image` = poster (TMDB `w780`), `og:locale` | `website`, first poster | `website`, the site image |
| Twitter | `summary_large_image` | same | same |
| `<html lang>` | page locale | same | same |

Texts of the templates live in the i18n resources (`en`, `ru`, `sv`, keys `seo.*`), not in code. A title longer than
65 characters falls back to a shorter localized template (`{name}: buy or rent | FilmSearch`), then `{name} | FilmSearch`,
then the name alone (cut at a word); a movie whose slug has a collision suffix adds its director to the name
(`The Odyssey (2026, Marcel Walz)`), so titles stay unique per language. Person pages (I26): title
`{name} movies — buy or rent online | FilmSearch`, description "{name} in the FilmSearch catalog: {three newest movies
with years}. Buy or rent them online.", Open Graph image = poster of the newest movie; a person whose slug has a
collision suffix adds their newest movie to the name (`Karl Berg (Beta)`). Collection pages (I27): title
`{title} — movies to buy or rent | FilmSearch`, description = the intro without markup, Open Graph image = poster of the
first movie. A description shorter than 50 characters gets
a localized tail ("Buy or rent it online at FilmSearch."). Later pages of a list say "page N" in the title. The site
image is `/og-image.png` (1200 × 630) and the logo `/logo.png`, both drawn by `next/og` at build time. Metadata is
always in `<head>` (`htmlLimitedBots: /.*/`: Next.js would stream it into `<body>` for clients it does not know as
bots). `noindex` pages get `<meta name="robots" content="noindex, follow">` (`nofollow` is not used).

## 6. Structured data (JSON-LD)

- **Movie page:** `Movie` with `name`, `alternateName` (original title when different), `url`, `image`,
  `description`, `datePublished`, `duration` (ISO 8601), `genre`, `inLanguage` (original language), `director` and
  `actor` (top 5) as `Person`, and `offers`: one `Offer` per active offer (`price`, `priceCurrency`, `availability`
  `InStock`, `url`, `name` "Buy" / "Rent for 48 hours" localized). Prices come from the API response, never from text.
  Plus `BreadcrumbList` (Catalog › first genre › movie).
- **No `aggregateRating`:** the ratings are TMDB's, not collected by the store; marking them up as the store's own
  ratings breaks the search engines' review snippet rules.
- **Catalog:** `WebSite` and `Organization` (name, logo, URL).
- **Genre page:** `CollectionPage` with an `ItemList` of the movies on the page, `BreadcrumbList`.
- **Person page** (I26): `ProfilePage` whose `mainEntity` is the `Person` (`name`, `url`, `sameAs` = the TMDB profile
  when the TMDB id is known), `hasPart` an `ItemList` of the person's movies (each once), and `BreadcrumbList`
  (Catalog › person). The `director` and `actor` of a movie page's `Movie` carry the `url` of their person page.
- **Collection page** (I27): `CollectionPage` with an `ItemList` of all its movies, `BreadcrumbList` (Catalog ›
  collection).
- **Escaping:** JSON-LD is serialized with `<` written as `<`, so a `</script>` in movie data cannot end the tag.
  Movie data is untrusted text (AGENTS.md security rules).

## 7. Sitemaps and robots.txt

- Served by the web app from `GET /api/catalog/sitemap` (I24, spec 04): paged movie slugs with `updatedAt`, genre
  slugs. Route handlers write the XML (`app/sitemap.xml/route.ts`, `app/sitemaps/[file]/route.ts`, `src/seo/sitemap.ts`):
  Next.js's `sitemap.ts` convention has no sitemap index with named parts. `robots.txt` is `app/robots.ts`.
- `/sitemap.xml` is an index: `/sitemaps/pages.xml` (the catalog), `/sitemaps/genres.xml`, `/sitemaps/movies-{n}.xml`
  (≤ 10 000 URLs each), `/sitemaps/people-{n}.xml` (I26, from `GET /api/catalog/sitemap/people`: people with at least
  2 movies, ≤ 10 000 each, `lastmod` = the newest change of their movies; not listed while there are none),
  `/sitemaps/collections.xml` (I27, from `GET /api/catalog/sitemap/collections`: published collections, `lastmod` = the
  last publication or edit; not listed while there are none). Each entry is the English URL with `xhtml:link rel="alternate"` for `en`, `ru`, `sv` and
  `x-default`; `lastmod` from the data.
- `robots.txt` allows everything except `/api/`, `/cart`, `/checkout/`, `/library`, `/chat`, `/login`, `/register`,
  `/admin` (with and without the `/ru`, `/sv` prefixes) and names the sitemap. `/search` is not disallowed, so its
  `noindex` can be read. AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) are allowed: being cited in AI
  answers is a goal.

## 8. Environments

- `Seo:AllowIndexing` (default `false`; `true` only on the public demo): when false, `robots.txt` is `Disallow: /`
  and every response carries `X-Robots-Tag: noindex`. Local runs, CI and a staging copy are never indexed.
- `Seo:PublicBaseUrl` (the demo's `PUBLIC_URL`): the origin of canonical URLs, alternates, sitemaps and Open Graph.

## 9. Performance

`NFR-12`: Core Web Vitals "good" at the 75th percentile (LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms) and Lighthouse
(mobile) SEO ≥ 95, performance ≥ 90 on the movie, genre and catalog pages.

- The movie poster is the LCP element: explicit width and height, `srcset` of TMDB's own sizes (`w92` … `w780`,
  `images.deviceSizes` / `imageSizes` in `next.config.ts`) through a custom `next/image` loader (`tmdbPosterLoader`,
  no image proxy), `fetchpriority="high"` and eager loading, `preconnect` to `image.tmdb.org`. In grids the first two
  posters load eagerly with high priority, the rest lazily.
- No external fonts. The client bundle of public pages has no code that is not needed there: the assistant's chat panel
  (with the Markdown renderer) loads when its drawer opens, and the browser gets only the texts of the page's language
  from the server (I24: movie page JavaScript 309 → 245 KB gzip). The filter panel gets its genres from the
  server (no layout shift after hydration).
- Lab numbers (I24, compose stack, Lighthouse 12 mobile): SEO 100 on all three pages; performance catalog 92, movie
  88–95, genre 82–83 (LCP of the first poster under simulated slow 4G); CLS ≤ 0.003. Field data and the demo: I25.

## 10. Measurement

Set up and reported in I25 ([plan](../plan/iterations/I25-seo-launch-measurement.md)); needs the public demo.

| Metric | Source | Kind |
|---|---|---|
| Lighthouse SEO and performance, Core Web Vitals (lab) | Lighthouse on catalog, movie, genre pages | target (`NFR-12`) |
| Crawl health: status codes, canonical, hreflang, noindex | a crawl of the sitemap URLs | target: 0 errors |
| Rich result validity | Rich Results Test, Search Console enhancements | target: 0 errors |
| Indexed pages per locale | Search Console, Bing Webmaster Tools | observed after 2, 4, 8 weeks |
| Impressions, clicks, CTR, average position, top queries per locale | Search Console | observed |
| Core Web Vitals (field) | Search Console / CrUX, when there is enough traffic | observed |
| Crawler visits per bot (Googlebot, Bingbot, GPTBot, ClaudeBot, PerplexityBot, social bots) | Caddy access logs | observed |

The pet project has little traffic, so outcome numbers are observed and reported, not targets.

---

**Previous:** [10 — Ops and security](10-ops-security.md) ·
**See also:** [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md) · [Guide ch. 15](../guide/15-seo-and-server-rendering.md) ·
[Roadmap M7](../plan/roadmap.md) · [Docs hub](../README.md)
