import { loadSitemap } from "@/server/catalog";
import { publicBaseUrl } from "@/server/config";
import { moviesPerSitemap, sitemapIndexXml, xmlResponse } from "@/seo/sitemap";

/**
 * `/sitemap.xml` (spec 11 §7, FR-SEO-8): the index of the sitemap files: `pages.xml`, `genres.xml` and one
 * `movies-{n}.xml` per 10 000 movies with an active offer. Rendered per request from cached API data.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const { total } = await loadSitemap(1, 1);
  const base = `${publicBaseUrl()}/sitemaps`;
  const movieFiles = Math.max(1, Math.ceil(total / moviesPerSitemap));
  return xmlResponse(
    sitemapIndexXml([
      { url: `${base}/pages.xml` },
      { url: `${base}/genres.xml` },
      ...Array.from({ length: movieFiles }, (_, index) => ({
        url: `${base}/movies-${String(index + 1)}.xml`,
      })),
    ]),
  );
}
