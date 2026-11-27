/** App paths of the public pages (spec 11 §2, §3), without a locale prefix: `Link to` adds it. */

/** A movie page: `/movies/the-godfather-1972`. */
export const moviePath = (slug: string) => `/movies/${slug}`;

/** A genre page: `/genres/drama`. */
export const genrePath = (slug: string) => `/genres/${slug}`;

/** A person page (I26): `/people/christopher-nolan`. */
export const personPath = (slug: string) => `/people/${slug}`;

/** A collection page (I27): `/collections/time-travel-without-the-action`. */
export const collectionPath = (slug: string) => `/collections/${slug}`;

/**
 * The page of a movie that may have left the catalog (a library entry): the slug URL, or the id URL, which answers 404
 * then (and a 308 to the slug while the movie exists).
 */
export function movieLink(movie: { slug: string | null; movieId: string }): string {
  return moviePath(movie.slug ?? movie.movieId);
}
