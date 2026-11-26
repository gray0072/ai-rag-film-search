/**
 * Cache tags of the server-side API responses (spec 11 §4, I24). Every cached response carries `catalog`; lists (and
 * person pages, I26: a list of a person's movies) also carry `movies`, the details of a movie `movie:{id}`. Revalidating a tag refreshes the responses and the cached pages
 * that used them, on their next request.
 * - Changed movies (TMDB import): `movie:{id}` of each (expired at once) and `movies` (stale-while-revalidate: the
 *   lists, genre pages and similar movies that show them, and the slug lookups).
 * - Everything (seed load, reindex): `catalog` (stale-while-revalidate).
 * No `server-only`: the tags are plain data, also used by tests.
 */
export const cacheTags = {
  catalog: "catalog",
  movies: "movies",
  genres: "genres",
  movie: (id: string) => `movie:${id}`,
} as const;

/** Spec 11 §4: a cached response is at most one hour old, even when a revalidation call was lost. */
export const cacheSeconds = 3600;

/** Most movie ids one revalidation call may carry (the API sends `catalog` instead above that). */
export const maxRevalidateMovies = 500;

/** The body of `POST /internal/revalidate`, as the API's `WebRevalidationNotifier` sends it. */
export interface RevalidateRequest {
  movies: string[];
  catalog: boolean;
}

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The tags to revalidate for a request body, or `undefined` when the body is not valid. */
export function tagsToRevalidate(body: unknown): string[] | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const { movies = [], catalog = false } = body as Partial<RevalidateRequest>;
  if (
    typeof catalog !== "boolean" ||
    !Array.isArray(movies) ||
    movies.length > maxRevalidateMovies ||
    !movies.every((id) => typeof id === "string" && guid.test(id))
  ) {
    return undefined;
  }
  if (catalog) {
    return [cacheTags.catalog];
  }
  if (movies.length === 0) {
    return [];
  }
  return [cacheTags.movies, ...new Set(movies.map((id) => cacheTags.movie(id.toLowerCase())))];
}
