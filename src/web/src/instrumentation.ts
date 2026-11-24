import { registerOTel } from "@vercel/otel";
import { apiInternalUrl } from "@/server/config";

/**
 * OpenTelemetry of the Next.js server (NFR-4): Next.js traces every request and render; the fetch instrumentation
 * traces the calls to the API and sends `traceparent` with them, so a page render and its API calls are one trace in
 * the Aspire dashboard. Spans are exported over OTLP (http/protobuf) when `OTEL_EXPORTER_OTLP_ENDPOINT` is set: by
 * Aspire in development, by compose for the dashboard profile; without it nothing is exported.
 */
export function register() {
  registerOTel({
    serviceName: process.env.OTEL_SERVICE_NAME ?? "web",
    instrumentationConfig: {
      // By default @vercel/otel propagates the context only to Vercel deployment URLs.
      fetch: { propagateContextUrls: [apiInternalUrl()] },
    },
  });
}
