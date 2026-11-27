# Session S34 — 2026-11-27 — AI-assisted collections

> [Docs](../../README.md) › [Prompt history](../README.md) › S34 · ← [S33](2026-11-26_S33_people-pages.md) · [I27 plan](../../plan/iterations/I27-ai-collections.md)

- **Iteration:** I27 (AI-assisted collections)
- **Agent:** Claude Code (VS Code)
- **Outcome:** I27 done. Content module (ADR-0015, migration `I27_AddCollections`): drafts from a theme (hybrid search
  + QU, texts by `collection-intro.v1` with a grounding check), admin review and publication, public
  `/collections/{slug}` with metadata, JSON-LD, sitemap and links from catalog and movie pages, revalidation by slug.
  New eval suite `collections` (15 themes): precision 85%, 0 names outside the members in final texts; Gemma vs DeepSeek
  as writer. Tests: .NET 617 (+20), web 138 unit (+13), 31 server rendering e2e (+3). Committed, not pushed.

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

## Prompt 2

English:

```text
Go.
```

Original (ru):

```text
го
```
