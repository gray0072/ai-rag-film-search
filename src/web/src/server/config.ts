/**
 * Settings of the web server, read from the environment at run time (the standalone server is built once and
 * configured per environment). Names in the configuration reference: `Web:ApiInternalUrl`, `Seo:AllowIndexing`.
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
