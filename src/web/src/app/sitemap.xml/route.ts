import { loadPeopleSitemap, loadSitemap } from "@/server/catalog";
import { loadCollectionsSitemap } from "@/server/content";
import { publicBaseUrl } from "@/server/config";
import { moviesPerSitemap, sitemapIndexXml, xmlResponse } from "@/seo/sitemap";

/**
 * `/sitemap.xml` (spec 11 §7, FR-SEO-8): the index of the sitemap files: `pages.xml`, `genres.xml` and one
 * `movies-{n}.xml` per 10 000 movies with an active offer, and one `people-{n}.xml` per 10 000 indexable person pages
 * (I26), and `collections.xml` while there are published collections (I27). Rendered per request from cached API data.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const [{ total }, people, collections] = await Promise.all([
    loadSitemap(1, 1),
    loadPeopleSitemap(1, 1),
    loadCollectionsSitemap(),
  ]);
  const base = `${publicBaseUrl()}/sitemaps`;
  const movieFiles = Math.max(1, Math.ceil(total / moviesPerSitemap));
  const peopleFiles = Math.ceil(people.total / moviesPerSitemap);
  return xmlResponse(
    sitemapIndexXml([
      { url: `${base}/pages.xml` },
      { url: `${base}/genres.xml` },
      ...Array.from({ length: movieFiles }, (_, index) => ({
        url: `${base}/movies-${String(index + 1)}.xml`,
      })),
      ...Array.from({ length: peopleFiles }, (_, index) => ({
        url: `${base}/people-${String(index + 1)}.xml`,
      })),
      ...(collections.collections.length > 0 ? [{ url: `${base}/collections.xml` }] : []),
    ]),
  );
}
