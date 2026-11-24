import type { MetadataRoute } from "next";
import { supportedLanguages } from "@/i18n/languages";
import { localizePath } from "@/i18n/paths";
import { allowIndexing, publicBaseUrl } from "@/server/config";

/** Read at run time: the same image serves an indexable demo and copies that must stay out of the index. */
export const dynamic = "force-dynamic";

/** Private and transactional areas (spec 11 §7). `/search` is not here: crawlers must read its `noindex`. */
const privatePaths = ["/cart", "/checkout/", "/library", "/chat", "/login", "/register", "/admin"];

/** The disallowed paths in every locale (`/cart`, `/ru/cart`, `/sv/cart`) and the API. */
export function disallowedPaths(): string[] {
  return [
    "/api/",
    ...supportedLanguages.flatMap((locale) =>
      privatePaths.map((path) => localizePath(path, locale)),
    ),
  ];
}

/**
 * `robots.txt` (spec 11 §7, §8, FR-SEO-7, FR-SEO-11). Indexing off (the default): everything is disallowed. On:
 * everything but the private areas, and the sitemap. AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended)
 * fall under `*` and are welcome: being cited in AI answers is a goal.
 */
export default function robots(): MetadataRoute.Robots {
  if (!allowIndexing()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: disallowedPaths() },
    sitemap: `${publicBaseUrl()}/sitemap.xml`,
  };
}
