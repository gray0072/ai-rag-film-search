import { loadSitemap } from "@/server/catalog";
import { genrePath, moviePath } from "@/seo/urls";
import { moviesPerSitemap, urlsetXml, xmlResponse, type SitemapEntry } from "@/seo/sitemap";

/**
 * The parts of the sitemap index (spec 11 §7): `pages.xml` (the catalog), `genres.xml` (the genre pages) and
 * `movies-{n}.xml` (10 000 movie pages each, `lastmod` from the data). Any other name is a 404.
 */
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;

  if (file === "pages.xml") {
    return xmlResponse(urlsetXml([{ path: "/" }]));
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

  return new Response("Not Found", { status: 404 });
}
