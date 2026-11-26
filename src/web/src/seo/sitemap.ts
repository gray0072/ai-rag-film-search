import { supportedLanguages } from "@/i18n/languages";
import { absoluteUrl } from "./urls";

/**
 * Sitemap XML (spec 11 §7, FR-SEO-8): each entry is the English URL with `xhtml:link rel="alternate"` for every locale
 * and `x-default`, and `lastmod` from the data. Written by hand: the format is small, and Next.js's `sitemap.ts` has no
 * sitemap index with named parts.
 */
export interface SitemapEntry {
  /** App path without a locale prefix: `/movies/the-godfather-1972`. */
  path: string;
  lastModified?: string | undefined;
}

/** Spec 11 §7: at most 10 000 URLs per file (the protocol allows 50 000); also the size of a people file (I26). */
export const moviesPerSitemap = 10_000;

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function urlsetXml(entries: readonly SitemapEntry[]): string {
  const urls = entries.map((entry) => {
    const links = [...supportedLanguages, "x-default" as const].map((hreflang) => {
      const href = absoluteUrl(entry.path, hreflang === "x-default" ? "en" : hreflang);
      return `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeXml(href)}"/>`;
    });
    return [
      "  <url>",
      `    <loc>${escapeXml(absoluteUrl(entry.path, "en"))}</loc>`,
      ...(entry.lastModified ? [`    <lastmod>${escapeXml(entry.lastModified)}</lastmod>`] : []),
      ...links,
      "  </url>",
    ].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

export function sitemapIndexXml(files: readonly { url: string; lastModified?: string }[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...files.map((file) =>
      [
        "  <sitemap>",
        `    <loc>${escapeXml(file.url)}</loc>`,
        ...(file.lastModified ? [`    <lastmod>${escapeXml(file.lastModified)}</lastmod>`] : []),
        "  </sitemap>",
      ].join("\n"),
    ),
    "</sitemapindex>",
    "",
  ].join("\n");
}

/** An XML response of a sitemap route; crawlers may cache it for an hour. */
export function xmlResponse(xml: string): Response {
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
