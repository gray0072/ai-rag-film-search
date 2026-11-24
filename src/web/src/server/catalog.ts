import "server-only";
import type { operations } from "@/api/schema";
import type { MovieDetails, SearchItem } from "@/api/types";
import type { SupportedLanguage } from "@/i18n/languages";
import { ApiUnavailableError, serverApi } from "./api";

type ListQuery = NonNullable<operations["ListMovies"]["parameters"]["query"]>;

/** A page of the catalog (`GET /api/movies`); throws when the API is not available. */
export async function loadMovieList(locale: SupportedLanguage, query: ListQuery) {
  const { data, response } = await serverApi(locale).GET("/api/movies", { params: { query } });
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
  const { data, response } = await serverApi(locale).GET("/api/movies/{id}", {
    params: { path: { id } },
  });
  if (response.status === 404 || response.status === 400) {
    return undefined;
  }
  if (!data) {
    throw new ApiUnavailableError("/api/movies/{id}", response.status);
  }
  return data;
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
    const { data } = await serverApi(locale).GET("/api/movies/{id}/similar", {
      params: { path: { id }, query: { limit: 10 } },
    });
    return data ?? [];
  } catch {
    return [];
  }
}
