# Session S29 — 2026-11-24 — SEO: analysis, Next.js decision, M7 plan

> [Docs](../../README.md) › [Prompt history](../README.md) › S29 · ← [S28](2026-11-19_S28_admin-ui.md)

- **Iteration:** — (planning of milestone M7, SEO; implementation starts with I23)
- **Agent:** Claude Code (VS Code)
- **Outcome:** Prompt 1: analysis in the chat (pages to index, URL scheme, seven rendering options, architecture
  impact). Prompt 2: the owner chose Next.js, English at the root, person pages and collections later. Written:
  [ADR-0014](../../adr/0014-nextjs-web-app-for-seo.md), [spec 11 SEO](../../spec/11-seo.md), `FR-SEO-1…13` and
  `NFR-12` in spec 01, [guide ch. 15](../../guide/15-seo-and-server-rendering.md) (business problem and design; evidence
  after I25), milestone M7 with plans [I23](../../plan/iterations/I23-nextjs-web-app.md) (Next.js migration),
  [I24](../../plan/iterations/I24-seo-features.md) (SEO features), [I25](../../plan/iterations/I25-seo-launch-measurement.md)
  (launch, metrics and the docs that need numbers), [I26](../../plan/iterations/I26-people-pages.md) and
  [I27](../../plan/iterations/I27-ai-collections.md) (later); specs 00, 02, 03, 04, 08, 10, ADR-0007/0012 notes, docs
  hub, guide ch. 1, learning path, handbook, journal, README and AGENTS.md linked. No code changed.

---

## Prompt 1

English:

```text
A new requirement has appeared: SEO.
Think through which pages should be optimized and propose implementation options. Describe how this will affect the
architecture. I lean towards Next.js; consider it among the others, but do not limit yourself to it.
```

Original (ru):

```text
появилось новое требование - SEO.
продумай какие страницы дожны быть оптимизированы и предложи варианты реализации. опиши, как это повлияет на архитектуру. у меня склонность к next.js, рассмотри его среди прочих, но не ограничивайся
```

## Prompt 2

English:

```text
Let's go with Next.js, English at the root, people and collections later — add them to the plan.
Write a document about this choice and about the business problem, and build it into the existing docs naturally.
Add an item to the plan so that the next session can start implementing it.
Check that the planning and documentation stage of this feature is complete, commit.
If some docs can only be written after the implementation, such as results or metric collection, add that to the plan too.
```

Original (ru):

```text
давай Next.js, английский в корне, люди и подборки потом, добавь их в план.
составь документ про этот выбор и про бизнес-задачу, органично встрой в существующие доки.
добавь пункт в план, чтобы следующая сессия смогла начать делать.
проверь что этап планирования и документирования этой фичи завершен, коммит.
если какие-то доки могут быть написаны только после реализации, может итоги или сбор метрик, добавь это тоже в план
```
