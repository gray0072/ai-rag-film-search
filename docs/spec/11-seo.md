# 11 — SEO: indexable pages, URLs, rendering, structured data

> [Docs](../README.md) › [Spec](00-overview.md) › 11 — SEO

Status: milestone M7. **I23 done** (server rendering, locale URLs, `noindex` of app pages, indexing guard); I24–I27 planned. Decision: [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md).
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
| Catalog with filters or a sort | `/?genres=…&sort=…` | `noindex, follow`; a single genre and nothing else → canonical `/genres/{slug}` | I23 (noindex), I24 (canonical) |
| Movie | `/movies/{slug}` (I23: `/movies/{id}`) | yes | I23 (rendering), I24 (slug, metadata, JSON-LD) |
| Genre | `/genres/{slug}`, `?page=N` | yes | I24 |
| Person (director, actor) | `/people/{slug}` | yes when the person has at least 2 movies in the catalog, else `noindex` | I26 |
| Collection | `/collections/{slug}` | yes when published | I27 |
| Search | `/search?q=…` | `noindex, follow` (search engines do not want internal search results) | I23 |
| Cart, checkout, library, chat, sign-in, registration, admin | `/cart`, `/checkout/*`, `/library`, `/chat/*`, `/login`, `/register`, `/admin/*` | `noindex`, disallowed in `robots.txt` | I23 |
| Not found | any unknown URL | HTTP 404 | I23 |

I23 notes: `robots.txt` with indexing off disallows everything; the list of disallowed app pages comes with I24 (the pages
already carry `noindex`). A 404 answers with the status and `noindex`, but Next.js sends a minimal HTML document for it
(the root layout is below the `[locale]` segment) and the browser draws the not-found page; crawlers go by the status.

## 3. URLs and languages

- **Locale in the path, English at the root:** `/movies/the-godfather-1972`, `/ru/movies/the-godfather-1972`,
  `/sv/movies/the-godfather-1972`. `/en/…` answers 308 to the form without a prefix. An unknown prefix is a 404.
- **No redirect by browser language** or IP: a crawler sends no language and would see only one. `/` redirects to
  `/ru` or `/sv` only when the visitor chose that language in the switcher (cookie `filmsearch-locale`). The switcher
  navigates to the same page in the other locale.
- The API locale follows the URL: server rendering sends `Accept-Language` of the page's locale.
- **Slugs** (I24): lower-case ASCII, words joined by `-`, from the English title and the year (`the-godfather-1972`,
  `amelie-2001`); a collision gets `-2`, `-3`. A slug is assigned once and never changes, also when the title changes.
  One slug for all locales. Old URLs `/movies/{id}` answer 308 to the slug URL. Genres already have slugs (spec 03).
- Query parameters other than `page` never make a URL indexable.
- Trailing slashes are removed (308).

## 4. Rendering and caching per route

| Route | Rendering | Cached | Revalidated |
|---|---|---|---|
| `/`, `/?page=N` | server | yes | tag `catalog`; at most 1 h old |
| `/?…filters` | server, dynamic | API responses only | — |
| `/movies/{slug}` | server | yes | tags `movie:{id}`, `catalog`; at most 1 h old |
| `/genres/{slug}` | server | yes | tag `catalog`; at most 1 h old |
| `/people/{slug}`, `/collections/{slug}` | server | yes | tags `person:{id}` / `collection:{id}`, `catalog` |
| Search, cart, checkout, library, chat, auth, admin | client components in a server-rendered layout | no | — |

Rules:
- **Public pages are anonymous.** Server rendering never reads or forwards cookies and never creates an owner. State
  of the visitor (cart badge, "in cart", "owned", the user menu) loads in the browser after hydration.
- **Data only through the API** (`openapi-fetch` with the internal base URL `Web:ApiInternalUrl`), never from the
  database. Server rendering never calls rate-limited endpoints (search, chat).
- **Freshness** (`FR-SEO-10`): after a TMDB import, a seed load or a reindex the Worker calls the web app's
  revalidation endpoint with the changed movie ids (or `catalog` for everything); the endpoint needs the shared secret
  `Web:RevalidateSecret`. A failed call is logged and does not fail the job; the 1-hour limit catches it.
- Errors (5xx from the API) are not cached; the page answers 503 with `Retry-After` (I24; in I23 the page's error
  boundary answers 500 with a retry button).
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

Texts of the templates live in the i18n resources (`en`, `ru`, `sv`), not in code. `noindex` pages get
`<meta name="robots" content="noindex, follow">` (`nofollow` is not used).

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
- **Escaping:** JSON-LD is serialized with `<` written as `<`, so a `</script>` in movie data cannot end the tag.
  Movie data is untrusted text (AGENTS.md security rules).

## 7. Sitemaps and robots.txt

- Served by the web app (`app/sitemap.ts`, `app/robots.ts`) from `GET /api/catalog/sitemap` (I24, spec 04): paged
  movie slugs with `updatedAt`, genre slugs.
- `/sitemap.xml` is an index: `movies-{n}.xml` (≤ 10 000 URLs each), `genres.xml`, `pages.xml`; later `people.xml`,
  `collections.xml`. Each entry is the English URL with `xhtml:link rel="alternate"` for `en`, `ru`, `sv` and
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

- The movie poster is the LCP element: explicit width and height, `srcset` of TMDB sizes (`w342`, `w500`, `w780`)
  through a custom `next/image` loader (no image proxy), `fetchpriority="high"`, `preconnect` to `image.tmdb.org`.
- No external fonts; the client bundle of public pages contains only the islands (header cart badge, offer buttons,
  language switcher).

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
