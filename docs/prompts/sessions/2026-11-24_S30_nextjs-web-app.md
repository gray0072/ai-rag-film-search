# Session S30 — 2026-11-24 — Next.js web app

> [Docs](../../README.md) › [Prompt history](../README.md) › S30 · ← [S29](2026-11-24_S29_seo-options.md) · [I23 plan](../../plan/iterations/I23-nextjs-web-app.md)

- **Iteration:** I23 (Next.js web app: server-rendered public pages, locale URLs)
- **Agent:** Claude Code (VS Code)
- **Outcome:** I23 done. The web app runs on Next.js 16.4 (App Router): catalog and movie pages rendered on the server
  (content and prices in the HTML), URLs per language (`/`, `/ru`, `/sv`, `src/proxy.ts`), `noindex` of app pages and
  an indexing guard (`SEO_ALLOW_INDEXING`), anonymous server rendering through `src/server`. AppHost on the Next.js dev
  server (developer certificate trust, OTLP/HTTP), compose with `web` (Next.js) and `proxy` (Caddy) images. Component
  tests ported with a memory router; new server rendering e2e tests against a stub API in CI. Found and fixed: chat
  buffered by Next's gzip in development, typed search text lost in a header Suspense boundary. Docs: AGENTS.md, specs
  02/07/10/11, ADR-0012/0014 notes, handbook, deploy README, journal M7 page, I23 Result. Committed, not pushed.

---

## Prompt 1

English:

```text
Let's do it, and commit.
```

Original (ru):

```text
делаем и коммит
```
