# ADR-0014 — Web app on Next.js: server-rendered public pages for SEO, a client app for the rest

> [Docs](../README.md) › [ADRs](README.md) › ADR-0014

- **Status:** Accepted
- **Date:** 2026-11-24
- **Iteration:** I23 (decided in session S29; SEO features in I24)

## Context
A new requirement: the store must be found by search engines and by AI answer engines (SEO, [spec 11](../spec/11-seo.md),
`FR-SEO-*`). The business reason is in [guide ch. 15](../guide/15-seo-and-server-rendering.md): a store that cannot be
found gets only the visitors it pays for.

The web app is a Vite single-page app (spec 02, [ADR-0007](0007-frontend-stack.md)) served as static files by Caddy
([ADR-0012](0012-deployment-docker-compose-vps.md)). For SEO this means:

- Every URL returns the same `index.html` with an empty `<div id="root">` and one `<title>`. Googlebot runs JavaScript,
  but later and not always; social preview bots (Telegram, Slack, Facebook, X) and AI crawlers (GPTBot, ClaudeBot,
  PerplexityBot) do not run it at all and see an empty page.
- Every URL answers 200, also `/movies/<unknown>` ("soft 404").
- The language comes from `localStorage` and the browser, not from the URL: crawlers see English only, and `hreflang`
  needs a URL per language.
- Movie URLs contain a GUID, no words.

Constraints:
- Prices and availability shown to a visitor come from the database (`FR-CAT-5`), and the catalog changes through the
  Worker (TMDB import, I16), not through deploys.
- Cart, library and chat belong to an owner cookie (spec 04). Bots must not create owners.
- The chat streams over SSE and must not be buffered by a proxy.
- Tests run without network or models (AGENTS.md).
- Self-hosted on one Docker host (ADR-0012), no vendor platform.
- The owner wants to learn Next.js; the project trains production skills, not only AI.

## Options
1. **Keep the SPA, inject meta tags on the server.** The API (or a small handler) serves `index.html` with `title`,
   meta, Open Graph and JSON-LD of the requested movie, and the correct status code. Pros: smallest change, no Node in
   production, social previews work. Cons: the body stays empty; content is visible only to Googlebot after rendering,
   not to AI crawlers. A half measure.
2. **Build-time prerendering (SSG).** About 1000 movies × 3 languages ≈ 3000 HTML files, still served by Caddy. Pros:
   fastest pages, no runtime. Cons: pages go stale between deploys (prices, new movies from the Worker), and rebuilding on
   every import makes the Worker a build server.
3. **React Router framework mode** (formerly Remix). The app already uses React Router in library mode. Pros: the
   cheapest migration (same components, Vite, Vitest, router), server loaders, a `meta` export per route, prerendering
   and SPA mode per route. Cons: a Node server in production; no built-in incremental regeneration, caching through HTTP
   headers.
4. **Next.js (App Router, React Server Components).** Pros: the most complete SEO toolset (`generateMetadata`,
   `sitemap.ts`, `robots.ts`, language alternates, middleware for locale routing); cached server rendering with
   **on-demand revalidation by tag**, which fits the Worker (an import revalidates the changed movies); the largest
   ecosystem and the most marketable skill. Cons: a rewrite of the routing layer (React Router → App Router) and of
   parts of the test setup (server components are tested end to end, not in Vitest); i18next needs a per-request
   instance on the server; a Node server in production; the incremental cache lives on one instance's file system.
5. **Astro for public pages + the SPA for the app.** Pros: almost no JavaScript on movie pages, the best Core Web
   Vitals, React components as islands. Cons: two front-end apps with two routers; the shared header with the cart has
   to be stitched together.
6. **Public pages in ASP.NET Core (Razor Pages or Blazor static SSR).** Pros: one stack, no Node in production, pages
   read `ICatalogReader` directly, `OutputCache` with tags. Cons: the movie card, header and styles exist twice (Razor
   and React); shadcn/ui components cannot be reused.
7. **TanStack Start.** Pros: Vite based, TanStack Query first, close to the current stack. Cons: the youngest of the
   options, fewer ready SEO solutions; more risk for a learning project.

Comparison:

| | Content in HTML | Migration | Fresh prices | New in production | Skill value |
|---|---|---|---|---|---|
| 1. Meta injection | no | smallest | yes | — | low |
| 2. SSG | yes | small | needs rebuilds | — | low |
| 3. React Router framework mode | yes | small | yes | Node | medium |
| 4. Next.js | yes | large | yes (tags) | Node | high |
| 5. Astro + SPA | yes | medium | yes | Node | medium |
| 6. Razor pages | yes | medium, UI twice | yes | — | medium |
| 7. TanStack Start | yes | medium | yes | Node | medium |

## Decision
**Next.js with the App Router, self-hosted** (`output: "standalone"` in a Node 24 container behind Caddy).

- **Rendering per route** ([spec 11 §4](../spec/11-seo.md#4-rendering-and-caching-per-route)): public pages (catalog,
  movie, genre, later people and collections) are server components rendered from the API and cached; everything
  personal (search, cart, checkout, library, chat, sign-in, admin) stays client components with TanStack Query, as today.
- **Public pages are anonymous.** Server rendering never reads or forwards cookies and never creates an owner; the cart
  badge, "owned" and "in cart" state and the user menu load in the browser after hydration. This keeps public pages
  cacheable and bots out of the owner table.
- **Data only through the API**, with the same generated types (`openapi-fetch` on the server with an internal base
  URL). Next.js does not read the database: the module rules (spec 02 §5) and the single contract stay.
- **The browser still calls `/api` directly** through Caddy, so SSE is never proxied by Next.js.
- **Locale in the path**, English at the root: `/movies/…`, `/ru/movies/…`, `/sv/movies/…`; `/en/…` redirects to the
  root form. No redirect by browser language (crawlers would see one language only); `/` redirects only when the visitor
  picked a language in the switcher (cookie).
- **Freshness:** cached pages carry tags (`movie:{id}`, `catalog`); the Worker revalidates them after an import, and a
  time limit (1 hour) catches anything missed.
- **The web app owns its URLs:** `sitemap.xml` and `robots.txt` are generated by Next.js from a small API endpoint
  (slugs and change dates). (The S29 analysis first suggested generating them in the API; with Next.js chosen, the URL
  scheme stays in one place.)
- **Kept from ADR-0007:** npm, shadcn/ui + Tailwind CSS v4, openapi-typescript + openapi-fetch + openapi-react-query,
  the committed OpenAPI document. **Kept from spec 02:** TanStack Query, i18next with the `en`/`ru`/`sv` resources
  (a per-request instance on the server; next-intl is the fallback if that turns out awkward in I23).
- **Replaced:** Vite as the app's build tool and dev server, React Router. (Vite stays as Vitest's engine.)

Why Next.js rather than React Router framework mode, the cheaper option: tag-based revalidation solves the freshness
constraint without inventing a cache, the SEO APIs are mature, and learning Next.js is an explicit goal of the owner.
The cost (a rewrite of routing and of page-level tests, about twice the work of option 3) is accepted and planned as a
separate iteration (I23) before the SEO features (I24).

## Consequences
- **A new runtime component:** the `web` container runs Node (Next.js server) instead of serving static files. Caddy
  moves to its own image (`filmsearch-proxy`: Caddy with the Caddyfile) and routes `/api/*`, `/fake-checkout*`, `/health`
  and `/alive` to the API and everything else to `web:3000`. ADR-0012's model (images from CI, one compose file) stays.
- **Aspire:** the AppHost starts the Next.js dev server instead of the Vite dev server and passes the API's internal
  URL; the dev server proxies `/api` to the API like Vite did (SSE through the dev proxy must be checked in I23).
- **Observability:** the Next.js server exports OpenTelemetry traces to the same collector and propagates
  `traceparent` to the API, so a page render and its API calls form one trace (NFR-4).
- **Rate limiting:** server rendering calls the API from one IP. The rule: server rendering never calls rate-limited
  endpoints (search, chat); catalog endpoints are not rate-limited.
- **Tests:** Vitest + Testing Library stay for client components and for pure functions (metadata, JSON-LD, URL
  helpers); `mockApi` stays. Async server components are tested end to end: Playwright against `next start` with a
  stubbed API, also with JavaScript turned off. AGENTS.md rules change in I23 (Vite notes, routing, commands).
- **Security:** movie texts are untrusted; JSON-LD must escape `<` (a `</script>` in an overview would break out of the
  tag), and meta values are escaped by React.
- **Watch:** Next.js features that assume a vendor platform (image optimization, multi-instance cache). Images stay on
  TMDB's CDN with a custom loader to TMDB sizes; the incremental cache is fine on one instance and needs a shared cache
  handler before a second web instance is started.
- **Payment return URLs** (`/checkout/success`, `/checkout/cancel`) keep working without a locale prefix (English, or
  the language cookie).
- **How to reverse:** the API contract does not change; client components are plain React. Moving to React Router
  framework mode would replace the routing and data-loading layer, not the components.

## Implementation notes (I23)
- **Next.js 16.4** (pinned). Its middleware file is `src/proxy.ts` (renamed from `middleware.ts` in Next 16) and runs on
  Node. The root layout is `app/[locale]/layout.tsx`; the proxy rewrites URLs without a prefix to the `en` segment.
- **i18next stayed** (next-intl was not needed): one instance per locale and render tree (`createI18n`), the locale from
  the route, the generated key types unchanged; `i18next-browser-languagedetector` was dropped.
- **Server data as props**, not hydrated into the TanStack Query cache: the catalog and movie views get their data from
  the server page; a filter or page change navigates and the server renders the new page (a transition keeps the old
  one dimmed meanwhile). Personal state stays in TanStack Query.
- **No caching yet:** the server pages render per request (`dynamic = "force-dynamic"`, `cache: "no-store"`); cache tags,
  the 1-hour limit and revalidation by the Worker come with I24, when there is something to revalidate.
- **Development:** the Next.js dev server rewrites `/api` and `/fake-checkout` to the API like the Vite proxy did. Its
  gzip compression buffered the chat stream (the whole answer at once); with `compress: false` it streams token by token
  (production compression is Caddy's). Node does not trust the ASP.NET development certificate; the AppHost hands it
  over with `WithDeveloperCertificateTrust(true)`.
- **404 pages:** with the root layout below a dynamic segment, a `notFound()` answers 404 with `noindex`, but Next.js
  sends a minimal HTML document and the browser draws the not-found page from the payload. Crawlers go by the status;
  `global-not-found.js` (experimental, unmatched URLs only) was not worth it.
- **Header in the HTML of every page:** components that read the query string while rendering need a Suspense boundary
  on prerendered pages; in the header such a boundary was rendered again when the router updated before hydration, and
  text typed into the search box early was lost. The header reads `window.location` in handlers and effects instead,
  and the search box is a plain `GET /search` form until hydration.

---

**Previous:** [ADR-0013](0013-admin-pages-in-the-store-app.md) · **See also:** [All ADRs](README.md) ·
[Spec 11 SEO](../spec/11-seo.md) · [Guide ch. 15](../guide/15-seo-and-server-rendering.md) ·
[I23 plan](../plan/iterations/I23-nextjs-web-app.md) · [Docs hub](../README.md)
