import type { TFunction } from "i18next";
import type { Metadata } from "next";
import type {
  CollectionDetails,
  GenreItem,
  MovieDetails,
  MovieSummary,
  PersonDetails,
} from "@/api/types";
import { plainIntro } from "@/features/collections/intro";
import { supportedLanguages, type SupportedLanguage } from "@/i18n/languages";
import { genreIntro } from "@/lib/genres";
import { posterUrl } from "@/lib/tmdb";
import { publicBaseUrl } from "@/server/config";
import { describe, fitTitle } from "./text";
import {
  absoluteUrl,
  collectionPath,
  genrePath,
  languageAlternates,
  moviePath,
  personPath,
  withPage,
} from "./urls";

/**
 * Metadata of the indexable pages (spec 11 §5, FR-SEO-2, FR-SEO-4): a localized title and description, the canonical
 * URL, `hreflang` alternates with `x-default`, Open Graph and a Twitter card. Texts come from the i18n resources
 * (`seo.*`, `genres.intro.*`); the data from the API.
 */

/** Open Graph locales of the UI languages. */
const ogLocales: Record<SupportedLanguage, string> = { en: "en_US", ru: "ru_RU", sv: "sv_SE" };

/** The site image (`app/og-image.png/route.tsx`): Open Graph of the catalog and pages without a poster. */
export const siteImage = { path: "/og-image.png", width: 1200, height: 630 } as const;

/** The logo of the `Organization` JSON-LD (`app/logo.png/route.tsx`). */
export const logoPath = "/logo.png";

interface PageSeo {
  /** App path of the page without a locale prefix, with `?page=N` for later pages. */
  path: string;
  locale: SupportedLanguage;
  title: string;
  description: string;
  type?: "website" | "video.movie";
  image?: { url: string; width: number; height: number; alt: string } | undefined;
}

export function pageMetadata(page: PageSeo): Metadata {
  const url = absoluteUrl(page.path, page.locale);
  const image = page.image ?? {
    url: `${publicBaseUrl()}${siteImage.path}`,
    width: siteImage.width,
    height: siteImage.height,
    alt: page.title,
  };
  return {
    title: { absolute: page.title },
    description: page.description,
    alternates: { canonical: url, languages: languageAlternates(page.path) },
    openGraph: {
      type: page.type ?? "website",
      url,
      siteName: "FilmSearch",
      title: page.title,
      description: page.description,
      locale: ogLocales[page.locale],
      alternateLocale: supportedLanguages
        .filter((locale) => locale !== page.locale)
        .map((locale) => ogLocales[locale]),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: [image.url],
    },
  };
}

/** The name of a page of a paged list: "Drama movies, page 2". */
function pageName(t: TFunction, name: string, page: number): string {
  return page > 1 ? t("seo.page", { name, page }) : name;
}

/** `/` and `/?page=N` (spec 11 §2: indexed, canonical to themselves). */
export function catalogMetadata(t: TFunction, locale: SupportedLanguage, page: number): Metadata {
  const name = pageName(t, t("seo.catalog.name"), page);
  return pageMetadata({
    path: withPage("/", page),
    locale,
    title: fitTitle([t("seo.site", { name }), name]),
    description: t("seo.catalog.description"),
  });
}

/** A slug with a collision suffix after the year (`the-odyssey-2026-2`): another movie has the same title and year. */
function hasCollisionSuffix(slug: string, year: number | null): boolean {
  if (year === null) {
    return false;
  }
  const marker = `-${String(year)}-`;
  const at = slug.lastIndexOf(marker);
  return at >= 0 && /^\d+$/.test(slug.slice(at + marker.length));
}

/**
 * "The Matrix (1999)", or the title alone when the year is unknown. A movie whose slug has a collision suffix shares
 * its title and year with another movie: its director tells them apart, so the page titles stay unique
 * ("The Odyssey (2026, Marcel Walz)").
 */
export function movieName(
  movie: Pick<MovieDetails, "title" | "year" | "slug" | "directors">,
): string {
  const director = hasCollisionSuffix(movie.slug, movie.year)
    ? movie.directors[0]?.name
    : undefined;
  const details = [movie.year === null ? undefined : String(movie.year), director].filter(Boolean);
  return details.length === 0 ? movie.title : `${movie.title} (${details.join(", ")})`;
}

export function movieMetadata(
  t: TFunction,
  locale: SupportedLanguage,
  movie: MovieDetails,
): Metadata {
  const name = movieName(movie);
  const poster = posterUrl(movie.posterPath, "w780");
  return pageMetadata({
    path: moviePath(movie.slug),
    locale,
    type: "video.movie",
    // The localized short form keeps the title unique per language when the movie's name is not translated.
    title: fitTitle([
      t("seo.movie.title", { name }),
      t("seo.movie.titleShort", { name }),
      t("seo.site", { name }),
      name,
    ]),
    description: describe(movie.overview, t("seo.movie.descriptionTail", { name })),
    image: poster
      ? { url: poster, width: 780, height: 1170, alt: t("movie.posterAlt", { title: movie.title }) }
      : undefined,
  });
}

export function genreMetadata(
  t: TFunction,
  locale: SupportedLanguage,
  genre: GenreItem,
  page: number,
  posterPath: string | null | undefined,
): Metadata {
  const name = pageName(t, t("seo.genre.name", { genre: genre.name }), page);
  const poster = posterUrl(posterPath, "w780");
  return pageMetadata({
    path: withPage(genrePath(genre.slug), page),
    locale,
    title: fitTitle([t("seo.genre.title", { name }), t("seo.site", { name }), name]),
    description: describe(genreIntro(t, genre), t("seo.catalog.description")),
    image: poster ? { url: poster, width: 780, height: 1170, alt: name } : undefined,
  });
}

/**
 * Spec 11 §2 (FR-SEO-12): a person page with fewer movies is thin content, `noindex` (and not in the sitemap). The API
 * uses the same number (`PersonDetails.MinIndexedMovies`).
 */
export const minIndexedPersonMovies = 2;

/** Every movie of a person once, in the order of the page: directed, written, then acted in. */
export function personMovies(person: PersonDetails): MovieSummary[] {
  const movies = new Map<string, MovieSummary>();
  for (const { movie } of [...person.directed, ...person.written, ...person.cast]) {
    if (!movies.has(movie.id)) {
      movies.set(movie.id, movie);
    }
  }
  return [...movies.values()];
}

/**
 * The person's name for titles: "Karl Berg", or with their newest movie when the slug has a collision suffix
 * (`karl-berg-2`: another person has the same name), so the page titles stay unique ("Karl Berg (Beta)"). A name that
 * ends in a digit itself ("Player 2" → `player-2`) has no suffix.
 */
export function personName(
  person: Pick<PersonDetails, "name" | "slug">,
  newest?: MovieSummary,
): string {
  const suffixed = /-\d+$/.test(person.slug) && !/\d$/.test(person.name.trim());
  return suffixed && newest ? `${person.name} (${newest.title})` : person.name;
}

export function personMetadata(
  t: TFunction,
  locale: SupportedLanguage,
  person: PersonDetails,
): Metadata {
  const movies = personMovies(person);
  const name = t("seo.person.name", { name: personName(person, movies[0]) });
  const titles = movies
    .slice(0, 3)
    .map((movie) => (movie.year === null ? movie.title : `${movie.title} (${String(movie.year)})`))
    .join(", ");
  const poster = posterUrl(movies[0]?.posterPath, "w780");
  const metadata = pageMetadata({
    path: personPath(person.slug),
    locale,
    title: fitTitle([t("seo.person.title", { name }), t("seo.site", { name }), name]),
    description: describe(
      t("seo.person.description", { name: person.name, movies: titles }),
      t("seo.catalog.description"),
    ),
    image: poster ? { url: poster, width: 780, height: 1170, alt: name } : undefined,
  });
  return person.movieCount < minIndexedPersonMovies
    ? { ...metadata, robots: { index: false, follow: true } }
    : metadata;
}

/** The meta description of a collection: its intro without markup (spec 11 §5). */
export function collectionDescription(t: TFunction, collection: CollectionDetails): string {
  return describe(plainIntro(collection.intro), t("seo.catalog.description"));
}

/**
 * A collection page (I27, FR-SEO-13): title `{title} — movies to buy or rent | FilmSearch` (shorter forms when long), the
 * intro as the description, the first movie's poster as the image. Only published collections have a page, so it is
 * always indexable.
 */
export function collectionMetadata(
  t: TFunction,
  locale: SupportedLanguage,
  collection: CollectionDetails,
): Metadata {
  const name = collection.title;
  const poster = posterUrl(collection.movies[0]?.posterPath, "w780");
  return pageMetadata({
    path: collectionPath(collection.slug),
    locale,
    title: fitTitle([t("seo.collection.title", { name }), t("seo.site", { name }), name]),
    description: collectionDescription(t, collection),
    image: poster ? { url: poster, width: 780, height: 1170, alt: name } : undefined,
  });
}
