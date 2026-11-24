# I25 — SEO launch and measurement: search consoles, baseline, results docs

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I25 · ← [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | todo |
| **Depends on** | I24; **a public demo on a domain** (the server and the domain are the owner's step, open since I20) |
| **Parallel with** | I26, I27 (the weeks of waiting between checkpoints) |
| **Spec** | [11 SEO §8, §10](../../spec/11-seo.md#10-measurement) |
| **Requirements** | NFR-12; outcome metrics of spec 11 §10 (observed, not targets) |

## Goal
The public demo is open to search engines, verified in Google Search Console and Bing Webmaster Tools, and measured:
a technical baseline on launch day, then indexing, impressions, clicks and crawler visits after 2, 4 and 8 weeks. The
documents that can only be written with real numbers are written: the guide's evidence, the journal of M7, the
handbook numbers.

## You will learn
Running a site in Search Console and Bing Webmaster Tools; reading coverage, `hreflang` and enhancement reports; the
difference between lab and field Core Web Vitals; how long indexing really takes; what AI crawlers do with a site;
reporting outcome metrics honestly when traffic is small.

## Tasks

### Launch (day 0)
- [ ] Prompt log, status `in progress` here and in the roadmap. The iteration stays `in progress` across the weeks;
  each checkpoint is a short session that appends to the "Progress" part of the Result.
- [ ] Public demo deployed with the I24 build; `Seo:AllowIndexing=true` and `Seo:PublicBaseUrl` set **only** there
  (`deploy/.env`); every other environment still answers `Disallow: /`.
- [ ] Verify the domain in Google Search Console (DNS TXT record) and Bing Webmaster Tools; submit `/sitemap.xml` in
  both. Record who has access (the owner) in the operator handbook, never tokens.
- [ ] Baseline report `evals/reports/YYYY-MM-DD_I25_seo-baseline.md`: `tools/seo-audit` against the public URL (0
  errors expected), Lighthouse mobile and desktop on the catalog, 3 movies and 2 genre pages in each of `en`, `ru`, `sv`
  (SEO, performance, LCP, CLS, TBT), Rich Results Test of one movie page by URL, response times of cached and uncached
  pages.
- [ ] Crawler visits: a script (`tools/seo-audit` subcommand or `deploy/` script) that counts requests per bot from the
  Caddy JSON access logs (Googlebot, Bingbot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot, social
  preview bots) and per kind of page; run it on day 0 as the zero line.

### Checkpoints (week 2, week 4, week 8)
- [ ] Export from Search Console: pages indexed / not indexed with reasons, per locale (by URL prefix); impressions,
  clicks, CTR, average position; top 20 queries per locale; `hreflang` and enhancement errors; Core Web Vitals (field)
  if there is enough traffic, else note "not enough data".
- [ ] Same from Bing Webmaster Tools (indexed pages, impressions, clicks, crawl errors).
- [ ] Crawler visits since the last checkpoint.
- [ ] Ask two AI answer engines (with web search) a few fixed questions (`where can I rent <movie> online`, in three
  languages) and record whether the store is cited. Qualitative, same questions every time.
- [ ] Append the numbers to the report (one section per checkpoint) and to the "Progress" part of this plan. Fix small
  problems found (coverage errors, wrong canonicals) in the same session with tests; bigger ones become follow-ups.

### Docs that need the numbers (after week 8, or earlier if the owner closes the iteration)
- [ ] Final report `evals/reports/YYYY-MM-DD_I25_seo-results.md`: the baseline and three checkpoints side by side,
  what worked, what did not, follow-ups.
- [ ] Guide ch. 15: fill "Evidence" with the numbers and links, add the pitfalls met in I23–I25, remove the "planned"
  status line.
- [ ] Journal: page `docs/journal/m7-discoverable-store.md` (I23, I24, I25 and, if done, I26, I27: plan vs fact,
  problems and solutions, numbers); M7 rows in the journal README (plan vs fact, "In numbers", "Problems and
  solutions").
- [ ] Handbook: product owner ("SEO in numbers", "What to watch": a weekly look at Search Console; the levers: genre
  intros, collections), operator (Search Console and Bing access, checks after a deploy: sitemap, robots per
  environment, revalidation metric; incident playbook "pages dropped from the index"), AI engineer (AI crawlers in the
  logs, citations in answer engines).
- [ ] README showcase: Lighthouse numbers and a screenshot of the movie page's rich result test or a search result.
- [ ] Docs hub: the SEO question row points to the results; learning path skill row checked against what was learned.
- [ ] Spec 11 §10: replace "planned" with the real sources and how each number is collected.
- [ ] Result section, status `done`.

## Out of scope
- Changing content or pages to chase rankings (new iterations if the numbers ask for it).
- Paid search, link building.

## Acceptance criteria
- [ ] Only the public demo is indexable (checked with `curl` of `robots.txt` and headers on the other environments).
- [ ] Domain verified in both consoles, sitemap accepted without errors.
- [ ] Baseline report committed on day 0; checkpoint sections for weeks 2, 4 and 8 committed (or the owner's decision
  to stop earlier recorded in the Result).
- [ ] The docs of the last task list are updated with the numbers.

## Open questions
- Which domain and server (owner).
- Whether to submit URLs to IndexNow (Bing, Yandex) to speed up indexing (decide on day 0; no package needed).

## Result
_Filled in during and at the end of the iteration. Progress per checkpoint goes under a "Progress" heading._
