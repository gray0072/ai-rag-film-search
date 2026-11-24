# Session S31 — 2026-11-24 — SEO features

> [Docs](../../README.md) › [Prompt history](../README.md) › S31 · ← [S30](2026-11-24_S30_nextjs-web-app.md) · [I24 plan](../../plan/iterations/I24-seo-features.md)

- **Iteration:** I24 (SEO: slugs, metadata, structured data, sitemaps, genre pages, revalidation)
- **Agent:** Claude Code (VS Code)
- **Outcome:** I24 done. Movie slugs (`MovieSlug`, migration with a backfill, never changed; old id URLs → 308 in the
  proxy), `by-slug` and sitemap endpoints, genre landing pages with localized intros (AI-drafted, to review),
  metadata (titles fitted to 65 characters, canonical, `hreflang`, Open Graph), JSON-LD with prices from the database,
  sitemap index and `robots.txt`, cached server pages with tag revalidation called by the Worker and the API
  (`ICatalogChangeNotifier`, `/internal/revalidate`), Caddy 503 with `Retry-After`, `next/image` with TMDB sizes, a
  lighter client bundle, and `tools/seo-audit`. Lab: audit 0 errors on 3057 pages, Lighthouse SEO 100, performance
  92 / 88–95 / 82–83. Tests: 576 .NET, 120 web, 25 SSR e2e. Docs: specs 03/04/08/11, handbook, guide ch. 15, journal,
  AGENTS.md, deploy README. Committed, not pushed.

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
