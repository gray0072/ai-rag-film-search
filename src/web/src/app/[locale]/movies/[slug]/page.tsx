import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { localizePath } from "@/i18n/paths";
import { serverTranslation } from "@/i18n/server";
import { moviePath } from "@/lib/paths";
import { breadcrumbJsonLd, graph, movieJsonLd } from "@/seo/jsonLd";
import { JsonLdScript } from "@/seo/JsonLdScript";
import { movieMetadata } from "@/seo/metadata";
import { absoluteUrl, genrePath } from "@/seo/urls";
import { isMovieId, loadMovie, loadMovieBySlug, loadSimilarMovies } from "@/server/catalog";
import { loadCollectionLinks } from "@/server/content";
import { pageLocale } from "@/server/locale";
import type { SupportedLanguage } from "@/i18n/languages";
import { MovieDetailsPage } from "@/views/MovieDetailsPage";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

/**
 * No movie page is rendered at build time; each one is rendered on its first request and then served from the cache
 * until a revalidation (tags `movie:{id}`, `catalog`) or at most an hour (spec 11 §4).
 */
export function generateStaticParams() {
  return [];
}

export const revalidate = 3600;

/** The movie of the URL: by slug, or by id for the URLs before I24, which answer 308 to the slug URL (FR-SEO-3). */
async function movieOf(locale: SupportedLanguage, segment: string) {
  if (isMovieId(segment)) {
    const movie = await loadMovie(locale, segment);
    if (!movie) {
      notFound();
    }
    permanentRedirect(localizePath(moviePath(movie.slug), locale));
  }
  return (await loadMovieBySlug(locale, segment)) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await pageLocale(params);
  const { slug } = await params;
  if (isMovieId(slug)) {
    // The page redirects; a second redirect thrown here would send the Location header twice.
    return {};
  }
  const movie = await movieOf(locale, slug);
  return movieMetadata(serverTranslation(locale), locale, movie);
}

/**
 * FR-CAT-3, FR-SEO-5: the movie page, rendered on the server: title, overview and prices are in the HTML, with the
 * `Movie` and `BreadcrumbList` JSON-LD; unknown slug → 404.
 */
export default async function MovieRoute({ params }: Props) {
  const locale = await pageLocale(params);
  const movie = await movieOf(locale, (await params).slug);
  const [similar, collections] = await Promise.all([
    loadSimilarMovies(locale, movie.id),
    loadCollectionLinks(locale, movie.id),
  ]);
  const t = serverTranslation(locale);
  const genre = movie.genres[0];
  const crumbs = [
    { name: t("nav.catalog"), url: absoluteUrl("/", locale) },
    ...(genre ? [{ name: genre.name, url: absoluteUrl(genrePath(genre.slug), locale) }] : []),
    { name: movie.title, url: absoluteUrl(moviePath(movie.slug), locale) },
  ];
  return (
    <>
      <JsonLdScript
        data={graph(
          movieJsonLd(movie, locale, {
            buy: t("seo.movie.buy"),
            rent: (hours) => t("seo.movie.rent", { hours }),
          }),
          breadcrumbJsonLd(crumbs),
        )}
      />
      <MovieDetailsPage movie={movie} similar={similar} collections={collections} />
    </>
  );
}
