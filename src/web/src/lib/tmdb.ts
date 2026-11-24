import type { ImageLoaderProps } from "next/image";

/** Poster widths of the TMDB image CDN. */
export const posterWidths = [92, 154, 185, 342, 500, 780] as const;

export type PosterSize = `w${(typeof posterWidths)[number]}`;

const imageBase = "https://image.tmdb.org/t/p/";

/** The origin of the TMDB images: the layout preconnects to it (spec 11 §9). */
export const tmdbImageOrigin = "https://image.tmdb.org";

/** The API stores TMDB poster paths only (spec 08); the image URL is built here. */
export function posterUrl(posterPath: string | null | undefined, size: PosterSize = "w342") {
  return posterPath ? `${imageBase}${size}${posterPath}` : undefined;
}

/**
 * `next/image` loader for TMDB posters (spec 11 §9): the smallest TMDB size at least as wide as the width the browser
 * asks for, so the `srcset` points straight at the CDN's ready-made sizes (no image proxy, no resizing on our server).
 * `src` is the TMDB poster path (`/abc.jpg`).
 */
export function tmdbPosterLoader({ src, width }: ImageLoaderProps): string {
  const size = posterWidths.find((candidate) => candidate >= width);
  return `${imageBase}${size === undefined ? "original" : `w${String(size)}`}${src}`;
}

export const tmdbSiteUrl = "https://www.themoviedb.org/";
