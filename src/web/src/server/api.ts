import "server-only";
import createFetchClient from "openapi-fetch";
import type { paths } from "@/api/schema";
import type { SupportedLanguage } from "@/i18n/languages";
import { apiInternalUrl } from "./config";

/**
 * The typed API client of server rendering (ADR-0014): the generated types of the browser client, the page's locale as
 * `Accept-Language`, and on purpose **no cookies** of the visitor. Public pages are anonymous: they are the same for
 * every visitor (cacheable, I24) and a crawler never becomes an owner. Only catalog endpoints are called from here,
 * never search or chat: those are rate-limited per client address, and every server request comes from one address.
 * `traceparent` is added by the fetch instrumentation (`src/instrumentation.ts`).
 */
export function serverApi(locale: SupportedLanguage) {
  return createFetchClient<paths>({
    baseUrl: apiInternalUrl(),
    headers: { "Accept-Language": locale },
    // Rendered per request until the pages get cache tags and revalidation (I24).
    fetch: (request) => globalThis.fetch(request, { cache: "no-store" }),
  });
}

/** The API did not answer, or answered with a server error: the page shows its error boundary. */
export class ApiUnavailableError extends Error {
  constructor(path: string, status: number | undefined) {
    super(`API ${path} failed${status === undefined ? "" : ` with HTTP ${String(status)}`}.`);
    this.name = "ApiUnavailableError";
  }
}
