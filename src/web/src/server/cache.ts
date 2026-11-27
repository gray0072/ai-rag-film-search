/**
 * Cache tags of the server-side API responses (spec 11 §4, I24). Every cached response carries `catalog`; lists (and
 * person pages, I26: a list of a person's movies) also carry `movies`, the details of a movie `movie:{id}`. Collections
 * (I27): every collection response carries `collections`, a collection page also `collection:{slug}` (a published slug
 * never changes) and `movies` (its movies and prices). Revalidating a tag refreshes the responses and the cached pages
 * that used them, on their next request.
 * - Changed movies (TMDB import): `movie:{id}` of each (expired at once) and `movies` (stale-while-revalidate: the
 *   lists, genre pages and similar movies that show them, and the slug lookups).
 * - Changed collections (publish, edit, unpublish, delete): `collection:{slug}` of each (expired at once) and
 *   `collections` (stale-while-revalidate: the links on the catalog and movie pages, the sitemap).
 * - Everything (seed load, reindex): `catalog` (stale-while-revalidate).
 * No `server-only`: the tags are plain data, also used by tests.
 */
export const cacheTags = {
  catalog: "catalog",
  movies: "movies",
  genres: "genres",
  collections: "collections",
  movie: (id: string) => `movie:${id}`,
  collection: (slug: string) => `collection:${slug}`,
} as const;

/** Tags of single pages: expired at once by a revalidation, the others are marked stale. */
export function expiresAtOnce(tag: string): boolean {
  return tag.startsWith("movie:") || tag.startsWith("collection:");
}

/** Spec 11 §4: a cached response is at most one hour old, even when a revalidation call was lost. */
export const cacheSeconds = 3600;

/** Most movie ids one revalidation call may carry (the API sends `catalog` instead above that). */
export const maxRevalidateMovies = 500;

/** The body of `POST /internal/revalidate`, as the API's `WebRevalidationNotifier` sends it (`collections`: slugs, I27). */
export interface RevalidateRequest {
  movies: string[];
  catalog: boolean;
  collections?: string[];
}

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The tags to revalidate for a request body, or `undefined` when the body is not valid. */
export function tagsToRevalidate(body: unknown): string[] | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const { movies = [], catalog = false, collections = [] } = body as Partial<RevalidateRequest>;
  if (
    typeof catalog !== "boolean" ||
    !Array.isArray(movies) ||
    movies.length > maxRevalidateMovies ||
    !movies.every((id) => typeof id === "string" && guid.test(id)) ||
    !Array.isArray(collections) ||
    collections.length > maxRevalidateMovies ||
    !collections.every(
      (value) => typeof value === "string" && value.length <= 100 && slug.test(value),
    )
  ) {
    return undefined;
  }
  if (catalog) {
    return [cacheTags.catalog];
  }
  return [
    ...(movies.length > 0
      ? [cacheTags.movies, ...new Set(movies.map((id) => cacheTags.movie(id.toLowerCase())))]
      : []),
    ...(collections.length > 0
      ? [cacheTags.collections, ...new Set(collections.map((value) => cacheTags.collection(value)))]
      : []),
  ];
}
