import type { MetadataRoute } from "next";
import { allowIndexing } from "@/server/config";

/** Read at run time: the same image serves an indexable demo and copies that must stay out of the index. */
export const dynamic = "force-dynamic";

/**
 * `robots.txt` (spec 11 §7, §8). Indexing off (the default): everything is disallowed. On: everything except the API
 * for now; the full list of disallowed app pages and the sitemap come with I24.
 */
export default function robots(): MetadataRoute.Robots {
  if (!allowIndexing()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" } };
}
