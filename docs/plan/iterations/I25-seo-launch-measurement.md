# I25 — SEO launch and measurement: search consoles, baseline, results docs

> [Docs](../../README.md) › [Roadmap](../roadmap.md) › I25 · ← [I24](I24-seo-features.md)

| | |
|---|---|
| **Status** | in progress (local preparation done in S32; waiting for the public demo) |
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
- [x] Prompt log, status `in progress` here and in the roadmap. The iteration stays `in progress` across the weeks;
  each checkpoint is a short session that appends to the "Progress" part of the Result.
- [ ] Public demo deployed with the I24 build; `Seo:AllowIndexing=true` and `Seo:PublicBaseUrl` set **only** there
  (`deploy/.env`); every other environment still answers `Disallow: /`.
- [ ] Verify the domain in Google Search Console (DNS TXT record) and Bing Webmaster Tools; submit `/sitemap.xml` in
  both. Record who has access (the owner) in the operator handbook, never tokens.
- [ ] Baseline report `evals/reports/YYYY-MM-DD_I25_seo-baseline.md`: `tools/seo-audit` against the public URL (0
  errors expected), Lighthouse mobile and desktop on the catalog, 3 movies and 2 genre pages in each of `en`, `ru`, `sv`
  (SEO, performance, LCP, CLS, TBT), Rich Results Test of one movie page by URL, response times of cached and uncached
  pages.
- [x] Crawler visits: a script (`tools/seo-audit` subcommand or `deploy/` script) that counts requests per bot from the
  Caddy JSON access logs (Googlebot, Bingbot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot, social
  preview bots) and per kind of page; run it on day 0 as the zero line. *(S32: `tools/seo-audit/bots.mjs`; the access
  log goes to a file in the volume `caddy-logs` too, so it survives deploys. Running it on day 0 is left.)*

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

### Progress

**S32, 2026-11-26: local preparation, no deployment** ([S32](../../prompts/sessions/2026-11-26_S32_seo-launch-prep-capacity.md)).
The owner decided not to deploy yet. Everything that does not need the public domain is done:

- **Crawler visits:** `tools/seo-audit/bots.mjs` reads Caddy's JSON access log (files, rolled `.gz` files, folders or
  stdin) and counts requests per bot, status class, kind of URL and language. Checked against the access log of the
  local stack with requests under the user agents of Googlebot, Bingbot, GPTBot, ClaudeBot and Facebook's preview bot
  (5 each, sorted into robots, sitemap, movie, genre and a 404).
- **The log survives deploys:** Caddy writes the access log to stdout *and* to `/var/log/caddy/access.log` in the new
  volume `caddy-logs` (rolled at 50 MB, gzipped, 90 days). Before, the log was only the container's stdout, which a
  deploy (new container) drops: an 8-week count would have been impossible. Docker logs of every service are rotated
  now (3 × 20 MB, `x-logging` in compose).
- **Only the demo is indexable:** `audit.mjs --expect-noindex` checks `robots.txt` and `X-Robots-Tag` of another
  environment; passed on the local stack (robots `Disallow: /`, `noindex` on catalog, `ru`, a `sv` genre page, search
  and the sitemap).
- **Server size for the launch** comes from the load tests of [I28](I28-capacity-load-tests.md) and the
  [capacity plan](../production-capacity.md).
- **IndexNow (open question): not at launch.** Google does not use it; Bing and Yandex find the pages through the
  submitted sitemap within days. It needs a key file at the site root and a call after every import (the revalidation
  hook of I24 would be the place). Decide again at the week-2 checkpoint if Bing has indexed little.

#### Launch day checklist

What is left needs the public domain (the owner's step):

1. Server of the size of the capacity plan's first step, DNS, `deploy/.env` with `SEO_ALLOW_INDEXING=true`,
   `PUBLIC_URL=https://<domain>`, `SITE_ADDRESS=<domain>` (only there); deploy the current tag.
2. `node tools/seo-audit/audit.mjs --base https://<domain> --out evals/reports/<date>_I25_seo-baseline-audit.md`
   (0 errors), and `--expect-noindex` against every other environment.
3. Google Search Console: add a *domain* property, verify with the DNS TXT record, submit `https://<domain>/sitemap.xml`.
   Bing Webmaster Tools: import the site from Search Console (or verify by DNS), submit the sitemap. Record in the
   operator handbook who has access (the owner), never tokens.
4. Lighthouse mobile and desktop (catalog, 3 movies, 2 genres, in `en`, `ru`, `sv`), Rich Results Test and
   validator.schema.org of one movie page by URL; response times of cached and uncached pages
   (`curl -w '%{time_starttransfer}'`, the first and the second request of a movie page). Write
   `evals/reports/<date>_I25_seo-baseline.md`.
5. Zero line of crawler visits: `bots.mjs` on the access log of day 0.
6. The fixed answer-engine questions (below) in two answer engines with web search, answers noted in the baseline.

**Answer-engine questions** (the same every checkpoint; `<movie>` = Fight Club, Amélie, The Seventh Seal):

| Language | Questions |
|---|---|
| en | "Where can I rent `<movie>` online?" · "Where can I buy `<movie>` as a digital download?" · "Recommend a sci-fi movie to rent tonight." |
| ru | "Где взять напрокат фильм `<movie>` онлайн?" · "Где купить цифровую копию фильма `<movie>`?" · "Посоветуй фантастику, которую можно взять напрокат сегодня." |
| sv | "Var kan jag hyra `<movie>` online?" · "Var kan jag köpa `<movie>` digitalt?" · "Tipsa om en science fiction-film att hyra i kväll." |

Record per answer: cited the store (yes / no / link), which other sites were cited.
