/**
 * Settings of the web server, read from the environment at run time (the standalone server is built once and
 * configured per environment). Names in the configuration reference: `Web:ApiInternalUrl`, `Seo:AllowIndexing`,
 * `Seo:PublicBaseUrl`, `Web:RevalidateSecret`.
 * No `server-only` here: the proxy and the instrumentation read these too.
 */

/**
 * Where server rendering reaches the API (`API_INTERNAL_URL`): `http://api:8080` in the compose stack, the API
 * endpoint from Aspire in development. Never the public URL: the request would leave the host and come back through
 * Caddy.
 */
export function apiInternalUrl(): string {
  return (process.env.API_INTERNAL_URL ?? "https://localhost:7180").replace(/\/+$/, "");
}

/**
 * Whether search engines may index this deployment (`SEO_ALLOW_INDEXING`, spec 11 §8). Off unless set to `true`:
 * local runs, CI and copies of the demo are never indexed; only the public demo turns it on.
 */
export function allowIndexing(): boolean {
  return process.env.SEO_ALLOW_INDEXING?.toLowerCase() === "true";
}

/**
 * The origin of canonical URLs, `hreflang` alternates, sitemaps and Open Graph (`SEO_PUBLIC_BASE_URL`, spec 11 §8): the
 * demo's `PUBLIC_URL`. Pages are the same on every host, so the absolute URLs come from configuration, never from the
 * request (a crawler that reaches the server by another name must still see the public URLs).
 */
export function publicBaseUrl(): string {
  return (process.env.SEO_PUBLIC_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

/**
 * Shared secret of the revalidation endpoint (`WEB_REVALIDATE_SECRET`, I24): the API and the Worker send it as a bearer
 * token after catalog changes. Unset: the endpoint refuses every call.
 */
export function revalidateSecret(): string | undefined {
  const secret = process.env.WEB_REVALIDATE_SECRET?.trim();
  return secret === undefined || secret === "" ? undefined : secret;
}
