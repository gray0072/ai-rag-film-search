# M7 — Discoverable store

> [Docs](../README.md) › [Journal](README.md) › M7 Discoverable store

**Plan:** make the store findable by search engines and AI answer engines: server-rendered public pages on Next.js,
a URL per language, metadata, structured data and sitemaps, then numbers from the search consoles
([roadmap](../plan/roadmap.md#milestones), [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md),
[spec 11](../spec/11-seo.md), [guide ch. 15](../guide/15-seo-and-server-rendering.md)). Planned in session S29.
**Fact so far:** I23 done on 2026-11-24 in one session (S30); I24–I27 to do.

| Iteration | Planned sessions | Fact | Key number |
|---|---|---|---|
| [I23 Next.js web app](#i23--nextjs-web-app) | 2–3 | S30 | 50 movie pages without cookies: 0 `Set-Cookie`, 0 new owners |

---

## I23 — Next.js web app

[Plan](../plan/iterations/I23-nextjs-web-app.md) · [Session S30](../prompts/sessions/2026-11-24_S30_nextjs-web-app.md) ·
[ADR-0014](../adr/0014-nextjs-web-app-for-seo.md)

**Built:** the web app on Next.js 16 (App Router) with every feature of I22. The catalog and the movie page are server
components: the HTML has the titles, the overview and the prices (also with JavaScript off), the movie page answers 404
for an unknown id. Every page has a URL per language (`/movies/…`, `/ru/movies/…`, `/sv/movies/…`; `/en/…` → 308) and
`<html lang>`; the language switcher keeps the page and remembers the choice for `/`. App pages and filtered catalog
pages are `noindex, follow`; with `SEO_ALLOW_INDEXING` off (the default) `robots.txt` disallows everything and every
page carries `X-Robots-Tag: noindex`. Server rendering is anonymous and calls only catalog endpoints. The deployment got
a fourth image (`filmsearch-proxy`, Caddy) next to the Next.js server (`filmsearch-web`); a page render is one trace
with its API calls:

![A movie page render in the Aspire dashboard: the web server's spans with the two API calls and their queries as children](../images/screenshots/nextjs-page-trace.png)

| Check | Result |
|---|---|
| Movie page render (dev, warm) | 0.22 s: the two API calls (details, similar movies) run in parallel, 83 and 94 ms |
| Chat stream through the dev server | 1 chunk at the end → 55 chunks over 3.7 s after `compress: false` |
| 50 movie pages without cookies (compose) | 0 `Set-Cookie`, owners 6 → 6 |
| Tests | 92 web unit (79 ported + 13 new), 12 server rendering e2e (new, in CI), 7 smoke, 530 .NET |
| Images | `filmsearch-web` 305 MB (Node 24 Alpine + standalone server), `filmsearch-proxy` 92 MB |

| Problem | Cause | Solution |
|---|---|---|
| Next.js would treat the page components as routes | `src/pages` is the Pages Router folder | Renamed to `src/views`; routes are thin files in `src/app/[locale]` |
| `next build` failed on prerendered pages | `useSearchParams()` outside a Suspense boundary | `ClientPage` (a boundary) around client pages; the layout reads no query-string hook |
| Text typed into the search box right after load was lost (smoke test, 1 in 3 runs) | The box was in a Suspense boundary; the router updated before it was hydrated, so React rendered it again | The header reads `window.location` in handlers and effects; the box is a `GET /search` form until hydration |
| Server rendering could not reach the API in development | Node trusts neither the ASP.NET dev certificate nor, with `NODE_USE_SYSTEM_CA`, the Windows store here | `WithDeveloperCertificateTrust(true)` on the web resource of the AppHost |
| The chat answer arrived at once through the dev server | Next.js gzip buffered the rewritten SSE response | `compress: false` (Caddy compresses in the deployment) |
| `next build` type check failed in a generated file | Next's route types do not pass `noUnusedLocals` | Unused code is checked by ESLint instead |
| A new `AGENTS.md` appeared in `src/web` | Next.js 16.4 writes one for coding agents | `agentRules: false`; the repository's AGENTS.md covers it |
| A 404 page has an empty HTML body | The root layout is below `[locale]`; Next.js sends a shell and the browser draws the not-found page | Accepted: status 404 and `noindex` are what crawlers use |
| The dashboard filled with traces of `/robots.txt` | Caddy's active health check of the web server every 5 s | Passive retries only (`lb_try_duration`) |
| `AddNextJsApp` did not build (warning as error) | The Aspire API is experimental | `AddJavaScriptApp(…, "dev")` with `WithHttpEndpoint(env: "PORT")` |

**Plan vs fact:** one session instead of 2–3. The router shim (`@/lib/router` with React Router's names) kept the
component changes to imports, and the memory router kept `renderApp(url)`, so the 79 component tests were ported almost
unchanged. Deviations: no page caching yet (moved to I24 with the revalidation it needs), the 404 HTML shell, and the
5xx → 503 rule of spec 11 §4 moved to I24.

---

**Previous:** [M5 Production ready](m5-production-ready.md) · **Back to:** [Journal](README.md) ·
**See also:** [Spec 11 SEO](../spec/11-seo.md) · [ADR-0014](../adr/0014-nextjs-web-app-for-seo.md) ·
[Guide ch. 15](../guide/15-seo-and-server-rendering.md)
