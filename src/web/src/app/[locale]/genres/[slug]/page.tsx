import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageSize, parsePage } from "@/features/filters/filters";
import type { SupportedLanguage } from "@/i18n/languages";
import { serverTranslation } from "@/i18n/server";
import { genreIntro } from "@/lib/genres";
import { breadcrumbJsonLd, genreJsonLd, graph } from "@/seo/jsonLd";
import { JsonLdScript } from "@/seo/JsonLdScript";
import { genreMetadata } from "@/seo/metadata";
import { absoluteUrl, genrePath, withPage } from "@/seo/urls";
import { loadGenres, loadMovieList } from "@/server/catalog";
import { pageLocale, toSearchParams } from "@/server/locale";
import { GenrePage } from "@/views/GenrePage";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The genre, its page of movies (by popularity) and all genres; an unknown genre or a page past the last one is a 404.
 * The API responses are cached under the `catalog` tags (spec 11 §4).
 */
async function load(locale: SupportedLanguage, slug: string, page: number) {
  const genres = await loadGenres(locale);
  const genre = genres.find((item) => item.slug === slug);
  if (!genre) {
    notFound();
  }
  const movies = await loadMovieList(locale, {
    genres: genre.slug,
    sort: "popularity",
    page,
    pageSize,
  });
  if (page > 1 && movies.items.length === 0) {
    notFound();
  }
  return { genre, genres, movies };
}

/** Spec 11 §5: canonical with `page` > 1; any other parameter is ignored (it never makes a URL of its own). */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const locale = await pageLocale(params);
  const page = parsePage(toSearchParams(await searchParams).get("page"));
  const { genre, movies } = await load(locale, (await params).slug, page);
  return genreMetadata(serverTranslation(locale), locale, genre, page, movies.items[0]?.posterPath);
}

/** FR-SEO-6: a genre landing page with a localized intro, rendered on the server. */
export default async function GenreRoute({ params, searchParams }: Props) {
  const locale = await pageLocale(params);
  const page = parsePage(toSearchParams(await searchParams).get("page"));
  const { genre, genres, movies } = await load(locale, (await params).slug, page);
  const t = serverTranslation(locale);
  const name = t("seo.genre.name", { genre: genre.name });
  const url = absoluteUrl(withPage(genrePath(genre.slug), page), locale);
  return (
    <>
      <JsonLdScript
        data={graph(
          genreJsonLd({
            name,
            description: genreIntro(t, genre),
            url,
            locale,
            movies: movies.items,
            firstPosition: (movies.page - 1) * movies.pageSize + 1,
          }),
          breadcrumbJsonLd([
            { name: t("nav.catalog"), url: absoluteUrl("/", locale) },
            { name: genre.name, url: absoluteUrl(genrePath(genre.slug), locale) },
          ]),
        )}
      />
      <GenrePage genre={genre} genres={genres} movies={movies} />
    </>
  );
}
