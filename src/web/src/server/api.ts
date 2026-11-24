import "server-only";
import createFetchClient from "openapi-fetch";
import type { paths } from "@/api/schema";
import type { SupportedLanguage } from "@/i18n/languages";
import { cacheSeconds, cacheTags } from "./cache";
import { apiInternalUrl } from "./config";

/**
 * The typed API client of server rendering (ADR-0014): the generated types of the browser client, the page's locale as
 * `Accept-Language`, and on purpose **no cookies** of the visitor. Public pages are anonymous: they are the same for
 * every visitor, so their API responses are cached (spec 11 §4, I24) and a crawler never becomes an owner. Only catalog
 * endpoints are called from here, never search or chat: those are rate-limited per client address, and every server
 * request comes from one address. `traceparent` is added by the fetch instrumentation (`src/instrumentation.ts`).
 *
 * Responses are kept in Next.js's data cache for at most an hour (`cacheSeconds`) under the given tags plus `catalog`;
 * the revalidation endpoint expires them earlier after a data change. Only 200 responses are stored: a 404 or an API
 * error is asked again on the next request.
 */
export function serverApi(locale: SupportedLanguage, tags: readonly string[] = []) {
  const next = { revalidate: cacheSeconds, tags: [cacheTags.catalog, ...tags] };
  return createFetchClient<paths>({
    baseUrl: apiInternalUrl(),
    headers: { "Accept-Language": locale },
    fetch: (request) => globalThis.fetch(request, { next }),
  });
}

/** The API did not answer, or answered with a server error: the page shows its error boundary. */
export class ApiUnavailableError extends Error {
  constructor(path: string, status: number | undefined) {
    super(`API ${path} failed${status === undefined ? "" : ` with HTTP ${String(status)}`}.`);
    this.name = "ApiUnavailableError";
  }
}
