import "server-only";
import type { CollectionDetails, CollectionSummary } from "@/api/types";
import type { SupportedLanguage } from "@/i18n/languages";
import { defaultLanguage } from "@/i18n/languages";
import { ApiUnavailableError, serverApi } from "./api";
import { cacheTags } from "./cache";

/**
 * A published collection page (I27), or `undefined` for an unknown, unpublished or malformed slug. Tagged
 * `collection:{slug}` (expired at once when the collection changes; a published slug never changes), `collections` and
 * `movies` (the members and their prices).
 */
export async function loadCollection(
  locale: SupportedLanguage,
  slug: string,
): Promise<CollectionDetails | undefined> {
  const { data, response } = await serverApi(locale, [
    cacheTags.movies,
    cacheTags.collections,
    cacheTags.collection(slug),
  ]).GET("/api/collections/{slug}", { params: { path: { slug } } });
  if (response.status === 404 || response.status === 400) {
    return undefined;
  }
  if (!data) {
    throw new ApiUnavailableError("/api/collections/{slug}", response.status);
  }
  return data;
}

/**
 * Published collections for the links of the catalog (all) and of a movie page (those with the movie). Links are
 * extras: a failure never fails the page, the section is simply not shown.
 */
export async function loadCollectionLinks(
  locale: SupportedLanguage,
  movieId?: string,
): Promise<CollectionSummary[]> {
  try {
    const { data } = await serverApi(locale, [cacheTags.collections]).GET("/api/collections", {
      params: { query: movieId ? { movieId, limit: 10 } : { limit: 12 } },
    });
    return data ?? [];
  } catch {
    return [];
  }
}

/** The published collections of the sitemap (`GET /api/catalog/sitemap/collections`, I27). */
export async function loadCollectionsSitemap() {
  const { data, response } = await serverApi(defaultLanguage, [cacheTags.collections]).GET(
    "/api/catalog/sitemap/collections",
  );
  if (!data) {
    throw new ApiUnavailableError("/api/catalog/sitemap/collections", response.status);
  }
  return data;
}
