import { loadPeopleSitemap, loadSitemap } from "@/server/catalog";
import { loadCollectionsSitemap } from "@/server/content";
import { collectionPath, genrePath, moviePath, personPath } from "@/seo/urls";
import { moviesPerSitemap, urlsetXml, xmlResponse, type SitemapEntry } from "@/seo/sitemap";

/**
 * The parts of the sitemap index (spec 11 §7): `pages.xml` (the catalog), `genres.xml` (the genre pages) and
 * `movies-{n}.xml` (10 000 movie pages each, `lastmod` from the data) and `people-{n}.xml` (I26: the indexable person
 * pages, 10 000 each, `lastmod` from their movies) and `collections.xml` (I27: the published collections, `lastmod` of
 * their last publication or edit). Any other name is a 404.
 */
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;

  if (file === "pages.xml") {
    return xmlResponse(urlsetXml([{ path: "/" }]));
  }

  if (file === "collections.xml") {
    const { collections } = await loadCollectionsSitemap();
    return xmlResponse(
      urlsetXml(
        collections.map((collection) => ({
          path: collectionPath(collection.slug),
          lastModified: collection.updatedAt,
        })),
      ),
    );
  }

  if (file === "genres.xml") {
    const { genres } = await loadSitemap(1, 1);
    return xmlResponse(urlsetXml(genres.map((slug) => ({ path: genrePath(slug) }))));
  }

  const movies = /^movies-([1-9][0-9]{0,3})\.xml$/.exec(file);
  if (movies) {
    const data = await loadSitemap(Number(movies[1]), moviesPerSitemap);
    if (data.movies.length === 0 && data.page > 1) {
      return new Response("Not Found", { status: 404 });
    }
    const entries: SitemapEntry[] = data.movies.map((movie) => ({
      path: moviePath(movie.slug),
      lastModified: movie.updatedAt,
    }));
    return xmlResponse(urlsetXml(entries));
  }

  const people = /^people-([1-9][0-9]{0,3})\.xml$/.exec(file);
  if (people) {
    const data = await loadPeopleSitemap(Number(people[1]), moviesPerSitemap);
    if (data.people.length === 0 && data.page > 1) {
      return new Response("Not Found", { status: 404 });
    }
    const entries: SitemapEntry[] = data.people.map((person) => ({
      path: personPath(person.slug),
      lastModified: person.updatedAt,
    }));
    return xmlResponse(urlsetXml(entries));
  }

  return new Response("Not Found", { status: 404 });
}
