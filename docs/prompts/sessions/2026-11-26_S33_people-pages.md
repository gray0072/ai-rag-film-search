# Session S33 — 2026-11-26 — Person pages

> [Docs](../../README.md) › [Prompt history](../README.md) › S33 · ← [S32](2026-11-26_S32_seo-launch-prep-capacity.md) · [I26 plan](../../plan/iterations/I26-people-pages.md)

- **Iteration:** I26 (person pages)
- **Agent:** Claude Code (VS Code)
- **Outcome:** I26 done. Person slugs (`PersonSlug`, migration `I26_AddPersonSlugs` with backfill), `GET /api/people/{slug}`,
  `GET /api/catalog/sitemap/people`, credit slugs in movie details; `/people/[slug]` in three languages (movies by role,
  metadata, `ProfilePage` / `Person` JSON-LD, `noindex` below 2 movies), credit links on movie pages, `people-{n}.xml`;
  audit tool covers person pages. Local audit of 8580 pages: 0 errors. Tests: 597 .NET, 125 web unit, 28 SSR e2e.
  Committed, not pushed. No deployment (owner).

---

## Prompt 1

English:

```text
Let's do it, and commit. There will be no deployment and no public URL yet; do what you can.
```

Original (ru):

```text
делаем и коммит. деплоя и публичного урл пока не будет, делай что можешь
```

## Prompt 2

English:

```text
Then turn on the computer.
```

Original (ru):

```text
потом включи комп
```
