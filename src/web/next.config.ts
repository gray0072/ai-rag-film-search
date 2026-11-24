import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import type { NextConfig } from "next";

/**
 * The browser calls the API on its own origin (`/api`, `/fake-checkout`). In the deployment Caddy routes those paths
 * to the API (deploy/Caddyfile); the Next.js dev server does it with rewrites, like the Vite proxy did before I23.
 * Aspire injects the API address through service discovery variables (WithReference(api)); without Aspire
 * (`npm run dev` alone) the API launch profile address is used.
 */
function devApiUrl(): string {
  return (
    process.env.API_HTTPS ??
    process.env.services__api__https__0 ??
    process.env.API_HTTP ??
    process.env.services__api__http__0 ??
    "https://localhost:7180"
  );
}

export default function config(phase: string): NextConfig {
  const development = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    // A self-contained Node server in .next/standalone (deploy/docker/web.Dockerfile, ADR-0014).
    output: "standalone",
    poweredByHeader: false,
    // Caddy compresses in the deployment. In development, Next.js's gzip buffered the chat stream that the rewrites
    // pass through (the whole answer arrived at once); without it, it streams token by token (checked in I23).
    compress: false,
    // Next.js would write an AGENTS.md of its own into src/web; the repository's AGENTS.md covers the web app (and
    // points to the Next.js docs bundled in node_modules/next/dist/docs).
    agentRules: false,
    reactStrictMode: true,
    // Metadata in <head> for every client, not only for the user agents Next.js knows as bots: dynamic pages (the
    // catalog, genre pages) would otherwise stream it into <body> for other crawlers, link previews and the audit tool
    // (tools/seo-audit), which read the HTML without JavaScript (I24).
    htmlLimitedBots: /.*/,
    // Posters come from the TMDB CDN through a custom loader (src/lib/tmdb.ts, spec 11 §9): the srcset widths are
    // TMDB's own sizes, so every candidate is a ready-made file (w92 … w780).
    images: { deviceSizes: [500, 780], imageSizes: [92, 154, 185, 342] },
    // The app has no locale-specific `next.config` i18n: locales are a route segment (`app/[locale]`, src/proxy.ts).
    ...(development && {
      rewrites() {
        const api = devApiUrl();
        return Promise.resolve({
          // Before the app routes and the proxy's rewrite to the `en` segment.
          beforeFiles: [
            { source: "/api/:path*", destination: `${api}/api/:path*` },
            { source: "/fake-checkout", destination: `${api}/fake-checkout` },
            { source: "/fake-checkout/:path*", destination: `${api}/fake-checkout/:path*` },
          ],
        });
      },
    }),
  };
}
