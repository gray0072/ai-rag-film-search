# FilmSearch documentation

> [README](../README.md) › Docs

FilmSearch is a learning pet project: a movie store with semantic search and an AI sales assistant. Its documentation
has four parts for four kinds of questions, plus the reference material they all link to.

```mermaid
flowchart LR
    R[README<br/>what it is, quick start] --> HUB{{Docs hub}}
    HUB --> G[📘 Guide<br/><i>why and how</i><br/>RAG and AI apps, theory to production]
    HUB --> J[📓 Journal<br/><i>what really happened</i><br/>plan vs fact, problems, fixes]
    HUB --> H[🧭 Handbook<br/><i>what it can do, who controls what</i><br/>a page per role]
    HUB --> REF[📚 Reference<br/>spec, ADRs, plan, runbooks,<br/>evaluation reports, prompts]
    G <--> J
    G <--> H
    J <--> REF
    G --> REF
    H --> REF
```

| Part | Question it answers | Read it when |
|---|---|---|
| 📘 [Guide](guide/README.md) | *How do you build an AI store, and why this way?* Theory, the business problem, the decisions, the numbers that proved them. | You want to learn RAG, embeddings, agents, evaluations, or understand why the code looks like it does. |
| 📓 [Journal](journal/README.md) | *What actually happened?* The plan of every iteration next to the fact: what was built, what went wrong, how it was fixed. | You want real problems and solutions, or the history of a decision. |
| 🧭 [Handbook](handbook/README.md) | *What can the system do, and where is it controlled?* One page per role, from non-technical to technical. | You use, own, run, change or tune the system. |
| 📚 Reference | *What exactly is specified and decided?* | You need the precise contract. |

## Start by role

| You are… | What you get | Start with | Then |
|---|---|---|---|
| 🛒 **Customer** (or demoing the app) | How to search, ask the assistant, buy and watch | [Handbook: customer](handbook/customer.md) | — |
| 📊 **Product owner / manager** | What the system can do, its limits, quality and cost numbers, the levers | [Handbook: product owner](handbook/product-owner.md) | [Guide ch. 1: the business problem](guide/01-business-problem.md), [Journal](journal/README.md) |
| 🛠️ **Administrator** | Admin pages: catalog, TMDB import, embeddings, jobs, AI profiles, collections; payment provider, budgets | [Handbook: administrator](handbook/administrator.md) | [Local setup](handbook/local-setup.md) |
| 🚦 **Operator / DevOps** | Environments, deploy, monitoring, capacity, incidents, backup, rollback | [Handbook: operator](handbook/operator.md) | [Deploy runbook](../deploy/README.md), [Observability runbook](runbooks/observability.md), [Capacity plan](plan/production-capacity.md) |
| 💻 **Developer** | Setup, architecture, code map, conventions, tests | [Handbook: developer](handbook/developer.md) | [Local setup](handbook/local-setup.md), [Architecture](spec/02-architecture.md), [AGENTS.md](../AGENTS.md) |
| 🧪 **AI engineer** | Models, prompts, search parameters, evaluation suites | [Handbook: AI engineer](handbook/ai-engineer.md) | [Guide](guide/README.md), [Evaluations](../evals/README.md), [reports](../evals/reports/) |
| 🎓 **Learner** (the main audience of a pet project) | RAG and AI engineering on a complete example | [Guide](guide/README.md) | [Learning path](learning-path.md), [Journal](journal/README.md) |

## Start by question

| Question | Answer |
|---|---|
| How do I run it on my machine? | [README quick start](../README.md#quick-start), then [local setup](handbook/local-setup.md) |
| What is RAG and where is it in the code? | [Guide ch. 9: RAG](guide/09-rag-grounded-answers.md), [ch. 10: agents and tools](guide/10-agents-and-tools.md) |
| Why PostgreSQL + pgvector and not a vector database? | [Guide ch. 6](guide/06-vector-search.md), [ADR-0001](adr/0001-postgresql-pgvector.md), [ADR-0008](adr/0008-vector-storage-per-dimension.md) |
| How good is search, in numbers? | [Guide ch. 11](guide/11-evaluation.md), [search evaluation reports](../evals/reports/), [I08 in the journal](journal/m2-smart-search.md) |
| How good is the assistant, and on which model? | [I14 assistant evaluation](../evals/reports/2026-11-18_I14_assistant-evaluation.md) |
| What does a chat answer cost, and how is spending capped? | [Handbook: product owner](handbook/product-owner.md), [ch. 13: observability and cost](guide/13-observability-and-cost.md), [observability runbook](runbooks/observability.md) |
| Which setting controls what, and what is its default? | [Configuration reference](handbook/configuration.md) |
| A user complains about an answer. How do I see what happened? | [Observability runbook](runbooks/observability.md) |
| How do I deploy or roll back? | [Handbook: operator](handbook/operator.md), [deploy runbook](../deploy/README.md) |
| Which problems came up while building it? | [Journal: problems and solutions](journal/README.md#problems-and-solutions) |
| How will people find the store from Google or an AI assistant, and why Next.js? | [Guide ch. 15: being found](guide/15-seo-and-server-rendering.md), [ADR-0014](adr/0014-nextjs-web-app-for-seo.md), [spec 11 SEO](spec/11-seo.md) |
| How does the AI write content pages without inventing movies? | [Guide ch. 15](guide/15-seo-and-server-rendering.md), [ADR-0015 collections](adr/0015-collections-in-a-content-module.md), [administrator: collections](handbook/administrator.md#collections), [collections evaluation](../evals/reports/2026-11-27_collections_deepseek-v4.1-flash.md) |
| Which pages does the store show to search engines? | [Spec 11 §2 pages](spec/11-seo.md#2-pages) (movies, genres, people, collections), [product owner: what search engines see](handbook/product-owner.md#what-search-engines-see-i24i27), [journal M7](journal/m7-discoverable-store.md) |
| How many users does one server hold, and what does growth cost? | [Production capacity plan](plan/production-capacity.md), [load testing runbook](runbooks/load-testing.md), [I28 report](../evals/reports/2026-11-26_I28_load-test.md) |
| What is planned next? | [Roadmap: M7 Discoverable store](plan/roadmap.md#milestones) (I23–I28 built; I25, the launch in search engines, waits for the public demo: [launch day checklist](plan/iterations/I25-seo-launch-measurement.md#launch-day-checklist)), [stretch goals](plan/roadmap.md#stretch-goals-after-m5-or-when-a-topic-is-interesting) |

## Reference

| Document | What it is |
|---|---|
| [Spec](spec/00-overview.md) | The source of truth for behavior: requirements, architecture, domain, API, search, assistant, payments, ingestion, evaluation, ops, SEO |
| [ADRs](adr/README.md) | Architecture decisions with alternatives and consequences |
| [Roadmap](plan/roadmap.md) and [iteration plans](plan/iterations/) | The plan: milestones, iterations, dependencies, tasks, acceptance criteria, results |
| [Runbooks](runbooks/observability.md) ([observability](runbooks/observability.md), [load testing](runbooks/load-testing.md)) and [deploy runbook](../deploy/README.md) | Step-by-step operations |
| [Production capacity plan](plan/production-capacity.md) | Users per server size, steps of growth, monthly cost (AWS, Azure, AI tiers), alerts and capacity signals |
| [Evaluations](../evals/README.md) and [reports](../evals/reports/) | How quality is measured, and the history of the numbers |
| [Learning path](learning-path.md) | AI-engineering skills mapped to iterations |
| [Prompt history](prompts/README.md) | Every prompt used to build the project, by session |
| [AGENTS.md](../AGENTS.md) | Rules for AI coding agents working in the repository |
| [Seed data](../data/seed/README.md), [AI playground](../tools/ai-playground/README.md), [SEO audit](../tools/seo-audit/README.md), [load tests](../deploy/loadtest/README.md) | Tools around the app |

## How these pages are written

- Markdown in the repository is the source. It reads on GitHub (diagrams are Mermaid) and is also published as a
  **[website with search](https://gray0072.github.io/ai-rag-film-search/)**, built from the same files by [tools/docs-site](../tools/docs-site/README.md)
  (I21, see the [plan](plan/iterations/I21-documentation.md)). A link check runs on every change.
- Every page starts with a breadcrumb line and ends with "See also" links, so you can switch between the guide, the
  journal and the handbook at any point.
- English only. The product itself speaks English, Russian and Swedish.
- Screenshots live in [images/screenshots](images/screenshots/) and are taken by a script:
  `npm run docs:screenshots` in `src/web` against a running app (see the script header).
