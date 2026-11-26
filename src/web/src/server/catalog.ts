import "server-only";
import type { operations } from "@/api/schema";
import type { GenreItem, MovieDetails, PersonDetails, SearchItem } from "@/api/types";
import type { SupportedLanguage } from "@/i18n/languages";
import { defaultLanguage } from "@/i18n/languages";
import { ApiUnavailableError, serverApi } from "./api";
import { cacheTags } from "./cache";

type ListQuery = NonNullable<operations["ListMovies"]["parameters"]["query"]>;

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether a movie URL segment is an id (the URLs before I24, answered with a 308 to the slug URL). */
export function isMovieId(segment: string): boolean {
  return guid.test(segment);
}

/** A page of the catalog (`GET /api/movies`); throws when the API is not available. */
export async function loadMovieList(locale: SupportedLanguage, query: ListQuery) {
  const { data, response } = await serverApi(locale, [cacheTags.movies]).GET("/api/movies", {
    params: { query },
  });
  if (!data) {
    throw new ApiUnavailableError("/api/movies", response.status);
  }
  return data;
}

/** A movie with its offers, or `undefined` for an unknown (404) or malformed (400) id. */
export async function loadMovie(
  locale: SupportedLanguage,
  id: string,
): Promise<MovieDetails | undefined> {
  const { data, response } = await serverApi(locale, [cacheTags.movie(id.toLowerCase())]).GET(
    "/api/movies/{id}",
    { params: { path: { id } } },
  );
  if (response.status === 404 || response.status === 400) {
    return undefined;
  }
  if (!data) {
    throw new ApiUnavailableError("/api/movies/{id}", response.status);
  }
  return data;
}

/**
 * The movie of a slug URL, or `undefined` for an unknown slug. Two cached calls: the slug's movie id (slugs never
 * change; tagged `movies`, so a slug of a newly imported movie is found after the import's revalidation), then the
 * details by id under `movie:{id}`, so a changed movie refreshes only its own page.
 */
export async function loadMovieBySlug(
  locale: SupportedLanguage,
  slug: string,
): Promise<MovieDetails | undefined> {
  const { data, response } = await serverApi(defaultLanguage, [cacheTags.movies]).GET(
    "/api/movies/by-slug/{slug}",
    { params: { path: { slug } } },
  );
  if (response.status === 404 || response.status === 400) {
    return undefined;
  }
  if (!data) {
    throw new ApiUnavailableError("/api/movies/by-slug/{slug}", response.status);
  }
  return loadMovie(locale, data.id);
}

/**
 * Similar movies of the movie page. They need embeddings (I06); without them, or when the call fails, the section is
 * simply not shown, so a failure here never fails the page.
 */
export async function loadSimilarMovies(
  locale: SupportedLanguage,
  id: string,
): Promise<SearchItem[]> {
  try {
    const { data } = await serverApi(locale, [cacheTags.movies]).GET("/api/movies/{id}/similar", {
      params: { path: { id }, query: { limit: 10 } },
    });
    return data ?? [];
  } catch {
    return [];
  }
}

/** Genres with localized names, sorted by name; throws when the API is not available. */
export async function loadGenres(locale: SupportedLanguage): Promise<GenreItem[]> {
  const { data, response } = await serverApi(locale, [cacheTags.genres]).GET("/api/genres");
  if (!data) {
    throw new ApiUnavailableError("/api/genres", response.status);
  }
  return data;
}

/** The genre links of the footer: never fail a page because of them. */
export async function loadFooterGenres(locale: SupportedLanguage): Promise<GenreItem[]> {
  try {
    return await loadGenres(locale);
  } catch {
    return [];
  }
}

/** A page of the sitemap data (`GET /api/catalog/sitemap`, spec 11 §7). */
export async function loadSitemap(page: number, pageSize: number) {
  const { data, response } = await serverApi(defaultLanguage, [cacheTags.movies]).GET(
    "/api/catalog/sitemap",
    { params: { query: { page, pageSize } } },
  );
  if (!data) {
    throw new ApiUnavailableError("/api/catalog/sitemap", response.status);
  }
  return data;
}

/**
 * A person page (I26), or `undefined` for an unknown or malformed slug. Cached under `movies`: the page is a list of
 * movies, and a person changes only with an import of their movies, which marks `movies` stale.
 */
export async function loadPerson(
  locale: SupportedLanguage,
  slug: string,
): Promise<PersonDetails | undefined> {
  const { data, response } = await serverApi(locale, [cacheTags.movies]).GET("/api/people/{slug}", {
    params: { path: { slug } },
  });
  if (response.status === 404 || response.status === 400) {
    return undefined;
  }
  if (!data) {
    throw new ApiUnavailableError("/api/people/{slug}", response.status);
  }
  return data;
}

/** A page of the people of the sitemap (`GET /api/catalog/sitemap/people`, I26). */
export async function loadPeopleSitemap(page: number, pageSize: number) {
  const { data, response } = await serverApi(defaultLanguage, [cacheTags.movies]).GET(
    "/api/catalog/sitemap/people",
    { params: { query: { page, pageSize } } },
  );
  if (!data) {
    throw new ApiUnavailableError("/api/catalog/sitemap/people", response.status);
  }
  return data;
}
