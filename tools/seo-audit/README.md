# SEO audit

> [Docs](../../docs/README.md) › [Spec 11 — SEO](../../docs/spec/11-seo.md) › SEO audit

A crawler of our own (I24): it reads the sitemap of a running FilmSearch, fetches every page it lists in every
language **without JavaScript**, as a search engine's first pass does, and checks what [spec 11](../../docs/spec/11-seo.md)
promises. Used in I24 against the local compose stack and in [I25](../../docs/plan/iterations/I25-seo-launch-measurement.md)
against the public demo. Node 24, no packages.

```bash
node tools/seo-audit/audit.mjs --base https://localhost --insecure --out evals/reports/<date>_I24_seo-audit.md
```

| Option | Meaning |
|---|---|
| `--base <url>` | The site (required). Canonical URLs must start with it: run the stack with `PUBLIC_URL` = this URL. |
| `--api <url>` | Where `/api` answers (default: the base; Caddy routes it). Used to compare the JSON-LD prices with the database. |
| `--out <file>` | Also write the Markdown report to a file. |
| `--limit <n>` | Check at most `n` movie pages (default: all of them, ×3 languages). |
| `--concurrency <n>` | Parallel requests (default 6). |
| `--insecure` | Accept a self-signed certificate (Caddy's local CA on `localhost`). |

The exit code is 1 when there is an error, so the audit can gate a release.

## What it checks

For every URL of the sitemap, in `en`, `ru` and `sv` (the `xhtml:link` alternates of the sitemap):

- HTTP 200 without a redirect; `<html lang>` is the page's language;
- a `<title>` of 10–65 characters, unique across the site; a meta description of 50–160 characters;
- `link rel=canonical` is the page's own URL; `hreflang` alternates for `en`, `ru`, `sv` and `x-default` (= English),
  the same set on every language version (reciprocal);
- no `noindex` (meta or `X-Robots-Tag`: a stack with `SEO_ALLOW_INDEXING=false` fails here on purpose);
- JSON-LD that parses: `Movie` with `name`, `url` and `Offer`s (`price`, `priceCurrency`, `availability`) plus a
  `BreadcrumbList` on movie pages, `CollectionPage` with an `ItemList` on genre pages, `WebSite` and `Organization` on
  the catalog; no `aggregateRating`;
- the JSON-LD prices of a movie equal the API's (`GET /api/movies/by-slug/{slug}`).

Spot checks: `noindex` of search, filtered catalog and app pages; 404 of unknown pages, slugs, genres and language
prefixes; 308 from the old id URLs, `/en/…` and trailing slashes (one `Location` header); `robots.txt` (private areas
disallowed in every language, `/search` allowed, the sitemap named); the revalidation route is not reachable from
outside (Caddy answers 404).

Not checked here: rendering with JavaScript, Core Web Vitals (Lighthouse), rich result eligibility (Google's Rich
Results Test). Those are manual lab checks of the iteration.

---

**See also:** [Spec 11 §10 Measurement](../../docs/spec/11-seo.md#10-measurement) · [I24 plan](../../docs/plan/iterations/I24-seo-features.md) · [Operator handbook](../../docs/handbook/operator.md)
