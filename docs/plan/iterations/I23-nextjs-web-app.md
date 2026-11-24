# I23 — Next.js web app: server-rendered public pages, locale URLs

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I23 · ← [I22](I22-admin-ui.md) · → [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | todo |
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
- [ ] Prompt log, status `in progress` here and in the roadmap.
- [ ] Read ADR-0014, spec 11 §2–4 and §8, the web part of AGENTS.md, `src/web/src/app/routes.tsx`, `src/test/mockApi.ts`,
  `deploy/Caddyfile`, `deploy/docker/web.Dockerfile`, `src/FilmSearch.AppHost/AppHost.cs`.
- [ ] Pin the current stable Next.js version; check that it supports React 19.x as used, and how its middleware file is
  named (`middleware.ts`, or `proxy.ts` in newer versions). Record the version and any API names that differ from
  this plan in the Result.

### App structure (in place, `src/web` stays the app folder, so CI paths and `openapi/` keep working)
- [ ] Next.js App Router under `src/web/src/app/[locale]/…`; move the current `src/app` files (providers, layout,
  query client) to `src/components/app/` or the new layout. `output: "standalone"`. Remove `index.html`, `main.tsx`,
  `routes.tsx` and React Router; keep Vite only as Vitest's engine (`vitest.config.ts`).
- [ ] Keep unchanged: `components/ui` (shadcn/ui), `features/*`, `i18n/locales/*.json`, `api/schema.d.ts`,
  `openapi/v1.json`, `gen:api`, Tailwind v4 (PostCSS plugin instead of the Vite plugin), the ESLint rule against letters
  in JSX text (add it to Next's ESLint config).
- [ ] Locale routing (spec 11 §3): middleware rewrites `/…` to the English segment, `/en/…` answers 308 without the
  prefix, unknown prefixes 404, trailing slashes 308; `/` redirects to `/ru` or `/sv` only with the cookie
  `filmsearch-locale`. `<html lang>` per locale. The language switcher navigates to the same path in the other locale
  and sets the cookie.
- [ ] i18n: one i18next instance per request on the server (resources bundled as now, typed keys kept), the client
  provider gets the locale from the route instead of `localStorage` / the browser. Drop
  `i18next-browser-languagedetector` if nothing uses it. If this turns out awkward with server components, switch to
  next-intl and record why (ADR-0014 names it as the fallback).

### Data
- [ ] Server API client: `openapi-fetch` with the generated types, base URL from `API_INTERNAL_URL`
  (config name `Web:ApiInternalUrl`), `Accept-Language` of the page's locale, **no cookies** forwarded, `traceparent`
  propagated. Only catalog endpoints (`/api/movies*`, `/api/genres`), never search or chat (rate limits).
- [ ] Browser API client unchanged: same-origin `/api`, `Accept-Language`, the first call of a page load alone (owner
  cookie race, spec 04).
- [ ] Server pages pass data to client components as props; client components keep TanStack Query for everything
  personal. Decide whether server data is also put into the Query cache (hydration) or only passed as props; default:
  props, record the choice.

### Pages
- [ ] **Server-rendered:** catalog `/` (first page and `?page=N`; filters and sort as `searchParams`, the filter panel
  is a client component that updates the URL), movie `/movies/[id]` (details, offers, similar movies). Personal state
  (in cart, owned, the offer buttons, the header cart badge, the user menu) is a client island.
- [ ] Unknown movie id and unknown routes call `notFound()`: HTTP 404 with the not-found page.
- [ ] **Client pages in server layouts:** search, cart, checkout success and cancel, library (`RequireAuth`), sign-in,
  registration, chat, admin (`AdminLayout`). Payment return URLs from the API (`/checkout/success`, `/checkout/cancel`)
  keep working without a locale prefix.
- [ ] `noindex, follow` metadata on every page that spec 11 §2 does not index (search, catalog with filters or sort, and
  the app pages).
- [ ] Environment guard (spec 11 §8): `SEO_ALLOW_INDEXING` (config `Seo:AllowIndexing`, default false) → `robots.txt`
  `Disallow: /` and `X-Robots-Tag: noindex` on every response. The full `robots.txt` is I24.

### Hosting and operations
- [ ] AppHost: replace `AddViteApp` with the Next.js dev server (`Aspire.Hosting.JavaScript`), pass `API_INTERNAL_URL`
  from the API endpoint; dev rewrites `/api/*`, `/fake-checkout*` to the API like the Vite proxy. **Check that the chat
  streams token by token through the dev proxy**; if it is buffered, record the fix (e.g. a dev-only direct origin for
  the chat stream).
- [ ] OpenTelemetry in the Next.js server (`instrumentation.ts`, OTLP exporter to the Aspire dashboard / the compose
  collector); a page render and its API calls share one trace.
- [ ] Deployment (ADR-0012 stays): `deploy/docker/web.Dockerfile` builds the standalone Next.js server (Node 24,
  non-root, `LABEL project=filmsearch`); new `deploy/docker/proxy.Dockerfile` (`caddy:2.11-alpine` + the Caddyfile,
  image `filmsearch-proxy`); the Caddyfile proxies `/api/*`, `/fake-checkout*`, `/health`, `/alive` to `api:8080` and the
  rest to `web:3000` (keep the security headers, compression, `lb_try_duration`; drop the static file and
  `try_files` part). Compose: `proxy` and `web` services; `deploy.sh` health check through the proxy; CI builds and
  pushes both images.
- [ ] Screenshot scripts and Playwright smoke tests use the new URLs.

### Tests
- [ ] Port the Vitest tests of client components: mock `next/navigation` instead of the React Router memory router;
  replace `renderApp(url)` with a helper that renders a page's client component with the providers. `mockApi`,
  `sse.ts` and the builders stay.
- [ ] Server-rendered pages end to end: Playwright against `next build && next start` with a small API stub
  (`src/web/e2e/stub-api`, recorded JSON for a few movies and genres), run in CI. Cases: catalog and movie HTML with
  JavaScript turned off contains the title, the overview and the prices; `/ru/movies/{id}` is Russian with
  `lang="ru"`; unknown movie → 404; `/en/…` → 308; no `Set-Cookie` on public pages; `X-Robots-Tag: noindex` when
  indexing is off.
- [ ] .NET tests unchanged (no API change expected; if one is needed, it gets tests).

### Docs
- [ ] AGENTS.md: frontend rules (Next.js, server/client boundary, no cookies on server pages), commands
  (`npm run dev`, `npm run build`, e2e with the stub), notes (remove the Vite `realpath` note if obsolete, add Windows
  pitfalls found), "Where things are".
- [ ] Spec 02 (drop the "until I23" markers), spec 10 §6 (proxy and web services), spec 11 status of I23 rows,
  ADR-0012 note, deploy README, handbook developer (code map, how to add a page), operator (services), configuration
  reference (`Web:ApiInternalUrl`, `Seo:AllowIndexing`), README quick start if commands changed.
- [ ] Journal: I23 row in the plan-vs-fact table (or the M7 page if it exists), problems met.
- [ ] Result section; list new and removed packages with the reason.

## Out of scope
- Slugs, titles and descriptions per page, Open Graph, JSON-LD, sitemaps, the full `robots.txt`, genre pages,
  revalidation from the Worker: [I24](I24-seo-features.md).
- Measuring anything in search engines: [I25](I25-seo-launch-measurement.md).
- Visual redesign. Pages look as after I22.

## Acceptance criteria
- [ ] Every feature of I22 works in the Next.js app: catalog with filters, movie page, search with all modes and query
  understanding, cart, fake and Stripe checkout, library, sign-in and registration with the cart merge, chat with
  streaming and confirmation, admin pages. Checked by hand against the AppHost and by the ported tests.
- [ ] `curl https://localhost/movies/{id}` returns HTML with the title, overview and prices; `/ru/movies/{id}` returns
  it in Russian with `lang="ru"`; an unknown id returns 404; `/en/movies/{id}` returns 308.
- [ ] Loading 50 movie pages without cookies creates no owner (owner count unchanged) and sets no cookie.
- [ ] The chat streams token by token in the AppHost and in the compose stack.
- [ ] A page render shows up in the Aspire dashboard as one trace with the API calls as children.
- [ ] `docker compose -f compose.yaml -f compose.build.yaml build` builds `filmsearch-web` and `filmsearch-proxy`;
  `SKIP_PULL=1 ./deploy.sh local` ends healthy; the Playwright smoke tests pass against it.
- [ ] With indexing off (the default), `robots.txt` disallows everything and every response has
  `X-Robots-Tag: noindex`.
- [ ] Build, format and all tests (.NET unit + integration, web unit, e2e with the stub) pass locally before the push,
  and in CI.
- [ ] Docs updated.

## Open questions
- i18next on the server vs next-intl (default: keep i18next).
- Server data in the TanStack Query cache (hydration) or props only (default: props).
- Catalog filters: server re-render on every change, or client fetch after the first server render (default: server
  re-render through the URL; measure that it feels as fast as now).

## Result
_Filled in at the end of the iteration: what was done, deviations from the plan, decisions, follow-ups, sessions (S..)._
