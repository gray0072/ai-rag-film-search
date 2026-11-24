# I23 — Next.js web app: server-rendered public pages, locale URLs

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I23 · ← [I22](I22-admin-ui.md) · → [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | done |
| **Depends on** | I22 |
| **Parallel with** | — (touches every page of the web app) |
| **Spec** | [11 SEO §2–4, §8](../../spec/11-seo.md), [02 Architecture](../../spec/02-architecture.md), [04 API](../../spec/04-api.md), [10 §6 Deployment](../../spec/10-ops-security.md#6-deployment-i20) |
| **Requirements** | FR-SEO-1, FR-SEO-2, FR-SEO-7 (noindex of app pages), FR-SEO-9, FR-SEO-11, NFR-4, NFR-10 |
| **Decision** | [ADR-0014](../../adr/0014-nextjs-web-app-for-seo.md) |

## Goal
The store runs on Next.js with the same features as after I22. The catalog and movie pages come from the server with
their content and prices in the HTML, every page has a URL per language (English at the root, `/ru`, `/sv`), unknown
pages answer 404, and nothing is indexable unless the environment allows it. No SEO features yet (slugs, metadata,
structured data, sitemaps are I24).

## You will learn
Next.js App Router: server and client components, where the boundary goes and why; per-route rendering and caching;
middleware for locale routing; running i18next on a server; calling a typed API from server code; testing server
components end to end; self-hosting Next.js in Docker behind a reverse proxy; OpenTelemetry in Node.

## Tasks

### Start
- [x] Prompt log, status `in progress` here and in the roadmap.
- [x] Read ADR-0014, spec 11 §2–4 and §8, the web part of AGENTS.md, `src/web/src/app/routes.tsx`, `src/test/mockApi.ts`,
  `deploy/Caddyfile`, `deploy/docker/web.Dockerfile`, `src/FilmSearch.AppHost/AppHost.cs`.
- [x] Pin the current stable Next.js version; check that it supports React 19.x as used, and how its middleware file is
  named (`middleware.ts`, or `proxy.ts` in newer versions). Record the version and any API names that differ from
  this plan in the Result.

### App structure (in place, `src/web` stays the app folder, so CI paths and `openapi/` keep working)
- [x] Next.js App Router under `src/web/src/app/[locale]/…`; move the current `src/app` files (providers, layout,
  query client) to `src/components/app/` or the new layout. `output: "standalone"`. Remove `index.html`, `main.tsx`,
  `routes.tsx` and React Router; keep Vite only as Vitest's engine (`vitest.config.ts`).
- [x] Keep unchanged: `components/ui` (shadcn/ui), `features/*`, `i18n/locales/*.json`, `api/schema.d.ts`,
  `openapi/v1.json`, `gen:api`, Tailwind v4 (PostCSS plugin instead of the Vite plugin), the ESLint rule against letters
  in JSX text (add it to Next's ESLint config).
- [x] Locale routing (spec 11 §3): middleware rewrites `/…` to the English segment, `/en/…` answers 308 without the
  prefix, unknown prefixes 404, trailing slashes 308; `/` redirects to `/ru` or `/sv` only with the cookie
  `filmsearch-locale`. `<html lang>` per locale. The language switcher navigates to the same path in the other locale
  and sets the cookie.
- [x] i18n: one i18next instance per request on the server (resources bundled as now, typed keys kept), the client
  provider gets the locale from the route instead of `localStorage` / the browser. Drop
  `i18next-browser-languagedetector` if nothing uses it. If this turns out awkward with server components, switch to
  next-intl and record why (ADR-0014 names it as the fallback).

### Data
- [x] Server API client: `openapi-fetch` with the generated types, base URL from `API_INTERNAL_URL`
  (config name `Web:ApiInternalUrl`), `Accept-Language` of the page's locale, **no cookies** forwarded, `traceparent`
  propagated. Only catalog endpoints (`/api/movies*`, `/api/genres`), never search or chat (rate limits).
- [x] Browser API client unchanged: same-origin `/api`, `Accept-Language`, the first call of a page load alone (owner
  cookie race, spec 04).
- [x] Server pages pass data to client components as props; client components keep TanStack Query for everything
  personal. Decide whether server data is also put into the Query cache (hydration) or only passed as props; default:
  props, record the choice.

### Pages
- [x] **Server-rendered:** catalog `/` (first page and `?page=N`; filters and sort as `searchParams`, the filter panel
  is a client component that updates the URL), movie `/movies/[id]` (details, offers, similar movies). Personal state
  (in cart, owned, the offer buttons, the header cart badge, the user menu) is a client island.
- [x] Unknown movie id and unknown routes call `notFound()`: HTTP 404 with the not-found page.
- [x] **Client pages in server layouts:** search, cart, checkout success and cancel, library (`RequireAuth`), sign-in,
  registration, chat, admin (`AdminLayout`). Payment return URLs from the API (`/checkout/success`, `/checkout/cancel`)
  keep working without a locale prefix.
- [x] `noindex, follow` metadata on every page that spec 11 §2 does not index (search, catalog with filters or sort, and
  the app pages).
- [x] Environment guard (spec 11 §8): `SEO_ALLOW_INDEXING` (config `Seo:AllowIndexing`, default false) → `robots.txt`
  `Disallow: /` and `X-Robots-Tag: noindex` on every response. The full `robots.txt` is I24.

### Hosting and operations
- [x] AppHost: replace `AddViteApp` with the Next.js dev server (`Aspire.Hosting.JavaScript`), pass `API_INTERNAL_URL`
  from the API endpoint; dev rewrites `/api/*`, `/fake-checkout*` to the API like the Vite proxy. **Check that the chat
  streams token by token through the dev proxy**; if it is buffered, record the fix (e.g. a dev-only direct origin for
  the chat stream).
- [x] OpenTelemetry in the Next.js server (`instrumentation.ts`, OTLP exporter to the Aspire dashboard / the compose
  collector); a page render and its API calls share one trace.
- [x] Deployment (ADR-0012 stays): `deploy/docker/web.Dockerfile` builds the standalone Next.js server (Node 24,
  non-root, `LABEL project=filmsearch`); new `deploy/docker/proxy.Dockerfile` (`caddy:2.11-alpine` + the Caddyfile,
  image `filmsearch-proxy`); the Caddyfile proxies `/api/*`, `/fake-checkout*`, `/health`, `/alive` to `api:8080` and the
  rest to `web:3000` (keep the security headers, compression, `lb_try_duration`; drop the static file and
  `try_files` part). Compose: `proxy` and `web` services; `deploy.sh` health check through the proxy; CI builds and
  pushes both images.
- [x] Screenshot scripts and Playwright smoke tests use the new URLs.

### Tests
- [x] Port the Vitest tests of client components: mock `next/navigation` instead of the React Router memory router;
  replace `renderApp(url)` with a helper that renders a page's client component with the providers. `mockApi`,
  `sse.ts` and the builders stay.
- [x] Server-rendered pages end to end: Playwright against `next build && next start` with a small API stub
  (`src/web/e2e/stub-api`, recorded JSON for a few movies and genres), run in CI. Cases: catalog and movie HTML with
  JavaScript turned off contains the title, the overview and the prices; `/ru/movies/{id}` is Russian with
  `lang="ru"`; unknown movie → 404; `/en/…` → 308; no `Set-Cookie` on public pages; `X-Robots-Tag: noindex` when
  indexing is off.
- [x] .NET tests unchanged (no API change expected; if one is needed, it gets tests).

### Docs
- [x] AGENTS.md: frontend rules (Next.js, server/client boundary, no cookies on server pages), commands
  (`npm run dev`, `npm run build`, e2e with the stub), notes (remove the Vite `realpath` note if obsolete, add Windows
  pitfalls found), "Where things are".
- [x] Spec 02 (drop the "until I23" markers), spec 10 §6 (proxy and web services), spec 11 status of I23 rows,
  ADR-0012 note, deploy README, handbook developer (code map, how to add a page), operator (services), configuration
  reference (`Web:ApiInternalUrl`, `Seo:AllowIndexing`), README quick start if commands changed.
- [x] Journal: I23 row in the plan-vs-fact table (or the M7 page if it exists), problems met.
- [x] Result section; list new and removed packages with the reason.

## Out of scope
- Slugs, titles and descriptions per page, Open Graph, JSON-LD, sitemaps, the full `robots.txt`, genre pages,
  revalidation from the Worker: [I24](I24-seo-features.md).
- Measuring anything in search engines: [I25](I25-seo-launch-measurement.md).
- Visual redesign. Pages look as after I22.

## Acceptance criteria
- [x] Every feature of I22 works in the Next.js app: catalog with filters, movie page, search with all modes and query
  understanding, cart, fake and Stripe checkout, library, sign-in and registration with the cart merge, chat with
  streaming and confirmation, admin pages. Checked by hand against the AppHost and by the ported tests.
- [x] `curl https://localhost/movies/{id}` returns HTML with the title, overview and prices; `/ru/movies/{id}` returns
  it in Russian with `lang="ru"`; an unknown id returns 404; `/en/movies/{id}` returns 308.
- [x] Loading 50 movie pages without cookies creates no owner (owner count unchanged) and sets no cookie.
- [x] The chat streams token by token in the AppHost and in the compose stack.
- [x] A page render shows up in the Aspire dashboard as one trace with the API calls as children.
- [x] `docker compose -f compose.yaml -f compose.build.yaml build` builds `filmsearch-web` and `filmsearch-proxy`;
  `SKIP_PULL=1 ./deploy.sh local` ends healthy; the Playwright smoke tests pass against it.
- [x] With indexing off (the default), `robots.txt` disallows everything and every response has
  `X-Robots-Tag: noindex`.
- [x] Build, format and all tests (.NET unit + integration, web unit, e2e with the stub) pass locally before the push,
  and in CI.
- [x] Docs updated.

## Open questions
- i18next on the server vs next-intl (default: keep i18next).
- Server data in the TanStack Query cache (hydration) or props only (default: props).
- Catalog filters: server re-render on every change, or client fetch after the first server render (default: server
  re-render through the URL; measure that it feels as fast as now).

## Result

Done in one session (S30), against an estimate of 2–3.

- **Versions.** Next.js **16.4.6** (pinned), React 19.3 as before. Next 16 names the middleware file `proxy.ts`
  (`export function proxy`); it runs on Node. Error boundaries get `retry` (not `reset`). The bundled docs in
  `node_modules/next/dist/docs` were the reference; AGENTS.md points to them.
- **Structure.** Routes in `src/web/src/app/[locale]/…` are thin: metadata, data loading, which view to render. The
  page components moved from `src/pages` to `src/views` (Next.js treats `src/pages` as the Pages Router), the app shell
  from `src/app` to `src/components/app`. `index.html`, `main.tsx`, `routes.tsx`, `vite.config.ts` and React Router are
  gone; Vitest has its own `vitest.config.ts`. One `tsconfig.json` for the app, the e2e tests and the config files.
- **Router shim.** `@/lib/router` gives components React Router's names (`Link to`, `NavLink`, `useNavigate`,
  `useSearchParams`, `useLocation`, `Navigate`, `useParams`) over `next/link` and `next/navigation`, in app paths
  without the locale; it adds `/ru` or `/sv`. Most components changed only their imports.
- **Locale routing** (`src/proxy.ts`): `/en/…` → 308; `/ru`, `/sv` pass; everything else is rewritten to the `en`
  segment (an unknown prefix becomes a 404 route); `/` and the payment return pages follow the `filmsearch-locale`
  cookie (307). Trailing slashes: Next's own 308. `splitLocale` also strips `/en`, so a prerendered page (internal
  `/en/cart`) and the browser (`/cart`) give the same app path, and hydration matches.
- **i18n** (open question 1): **i18next stays**, one instance per locale and render tree (`createI18n`,
  `LocaleProvider`), the locale from the route; `useLocale()` replaced the global `currentLanguage()`. The language
  switcher navigates to the same path in the other locale (client navigation, queries refetched in the new language)
  and sets the cookie. next-intl was not needed.
- **Data** (open question 2): **props**, not hydration into the Query cache. `src/server/api.ts` (`serverApi`:
  `openapi-fetch` with the generated types, `API_INTERNAL_URL`, `Accept-Language` of the page, no cookies,
  `cache: "no-store"`) and loaders in `src/server/catalog.ts`. The browser client is unchanged apart from taking the
  language from `LocaleProvider` and not touching `window` at import (client components render on the server too).
- **Catalog filters** (open question 3): **server re-render through the URL**. The view starts a transition for the
  navigation, so the old page stays (dimmed) until the server's new page arrives; on the dev stack a filter change took
  0.4–0.8 s, as before.
- **Pages.** Server-rendered: catalog (`noindex` when any parameter other than `page` is present) and movie (details
  and similar movies in parallel; unknown or malformed id → `notFound()`). Client pages in `ClientPage` (a Suspense
  boundary): search, cart, checkout success and cancel, library (`RequireAuth`), login, register, admin (in the admin
  layout), chat. The chat is rendered by `chat/layout.tsx`, so it stays mounted when a new conversation gets its URL in
  the middle of a streamed answer. Unknown routes: `[...rest]` → `notFound()`.
- **Indexing guard.** `SEO_ALLOW_INDEXING` (`Seo:AllowIndexing`, default false): `robots.txt` (`app/robots.ts`, read at
  run time) disallows everything and the proxy adds `X-Robots-Tag: noindex` to every page response.
- **Hosting.** AppHost: `AddJavaScriptApp("web", "../web", "dev")` + `WithHttpEndpoint(env: "PORT")` (`AddNextJsApp`
  is experimental), `API_INTERNAL_URL`, `WithDeveloperCertificateTrust(true)`, `WithOtlpExporter(HttpProtobuf)`; the
  dashboard got its OTLP/HTTP endpoint in the launch profile. Dev rewrites for `/api` and `/fake-checkout`.
  **The chat did not stream through the dev rewrites** (Next's gzip buffered the whole answer): `compress: false`
  fixed it (55 chunks over 3.7 s; Caddy compresses in the deployment). OpenTelemetry: `src/instrumentation.ts` with
  `@vercel/otel`, `traceparent` propagated to `API_INTERNAL_URL`; a movie page render is one trace with the API calls
  and their queries as children ([screenshot](../../images/screenshots/nextjs-page-trace.png)).
- **Deployment.** `web.Dockerfile` builds the standalone server (Node 24 Alpine, user `node`, 305 MB); new
  `proxy.Dockerfile` (Caddy with the Caddyfile, 92 MB); the Caddyfile proxies the rest to `web:3000` with
  `lb_try_duration` but without an active health check (it filled the traces with `/robots.txt` every 5 s). Compose:
  `web` and `proxy` services, `SEO_ALLOW_INDEXING`, `WEB_OTEL_EXPORTER_OTLP_ENDPOINT` (the dashboard's OTLP/HTTP port
  18890); `deploy.sh` checks health through `proxy`; the release workflow pushes the proxy image too.
- **Tests.** The 79 component tests were ported almost unchanged: `renderApp(url)` stays, with a memory router for
  `next/navigation` and `next/link` (`src/test/memoryRouter.tsx`) and a route table (`src/test/appRoutes.tsx`) that
  runs the real server loaders against `mockApi`; other languages by URL (`/ru/login`). New: `paths.test.ts`,
  `proxy.test.ts` (node environment); 92 web tests in all. Server rendering e2e (`e2e/ssr`, 12 tests, in CI after the
  build): HTML without JavaScript, Russian and Swedish pages, 404s, 308s, the cookie redirect, no `Set-Cookie`,
  `X-Robots-Tag`, `robots.txt`, `noindex, follow` meta, hydration and client navigation; against `e2e/stub-api`
  (recorded JSON of three movies in three languages). Smoke tests: one more (server-rendered movie page per language);
  `e2e/ssr` is excluded there. .NET tests unchanged (530 pass); no API change.
- **Manual checks.** Against the AppHost with LM Studio: the whole store flow in a browser script (catalog, filters,
  pages, movie, cart badge, fake checkout, Swedish switch and cookie, search in Swedish, library sign-in redirect,
  registration with cart merge, admin "no access" and the four admin pages as admin, 404 with layout); chat streaming;
  the trace. Against `SKIP_PULL=1 ./deploy.sh local`: healthy (Degraded without LM Studio), server-rendered HTML
  through Caddy, 404 / 308 / `robots.txt` / headers, smoke tests 6 passed + 1 skipped (and 8 of 8 repeats of the
  search test), 50 movie pages without cookies (0 `Set-Cookie`, owners 6 → 6), chat streaming through Caddy
  (63 chunks), web traces in the compose dashboard, requests bridged during a web restart.
- **Deviations.** (1) No page caching in I23: pages render per request; cache tags, the 1-hour limit and revalidation
  are I24 (they need each other). (2) A `notFound()` answers 404 with `noindex`, but the HTML is Next's minimal
  document and the browser draws the not-found page (root layout below `[locale]`; `global-not-found.js` covers only
  unmatched URLs and is experimental). (3) The API's 5xx are a 500 with the error boundary, not 503 with
  `Retry-After` (spec 11 §4): moved to I24. (4) `noUnusedLocals` / `noUnusedParameters` were dropped from tsconfig
  (Next's generated route types fail them); ESLint's `no-unused-vars` checks the app. (5) The header reads the query
  string from `window.location` in handlers and effects instead of a hook, and the search box is a `GET /search` form:
  with a Suspense boundary in the header, text typed right after load was lost (found by the smoke test). (6) The
  plan's "helper that renders a page's client component" became the memory router + route table, which kept
  `renderApp(url)`.
- **Packages.** Added: `next` 16.4.6 (the framework, ADR-0014), `server-only` (a build error if server code reaches the
  browser bundle), `@vercel/otel` + `@opentelemetry/api` (OpenTelemetry for Next.js, the way its docs recommend),
  `@tailwindcss/postcss` (Tailwind through PostCSS instead of the Vite plugin), `@next/eslint-plugin-next` (Next.js
  lint rules; the full `eslint-config-next` brings plugins that may not support ESLint 10). Removed: `react-router`,
  `i18next-browser-languagedetector`, `@tailwindcss/vite`, `@vitejs/plugin-react`, `eslint-plugin-react-refresh`.
  `vite` stays as Vitest's engine.
- **Docs.** AGENTS.md (frontend rules, commands, notes, where things are), spec 02, 07, 10 §6, 11 (status, I23 notes),
  ADR-0012 and ADR-0014 (implementation notes), deploy README, handbook (developer: code map and "a new page"
  walkthrough; operator; local setup; configuration: Web app section), guide ch. 2, README, journal (new M7 page).
- **Follow-ups (I24).** Page caching with tags and revalidation; 503 with `Retry-After` on API errors; the full
  `robots.txt`; `next/image` with a TMDB loader for posters (the movie page's poster already loads eagerly with high
  priority); consider `prefetch={false}` on movie cards (a catalog page prefetches up to 20 movie routes).
- No AI behavior changed, so no evaluation run.
- **Sessions:** S30.
