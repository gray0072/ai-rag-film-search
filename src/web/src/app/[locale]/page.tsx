import type { Metadata } from "next";
import { parseFilters, parsePage, parseSort, toListQuery } from "@/features/filters/filters";
import { loadMovieList } from "@/server/catalog";
import { pageLocale, toSearchParams } from "@/server/locale";
import { noindex } from "@/server/metadata";
import { CatalogPage } from "@/views/CatalogPage";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Rendered per request until I24 adds cache tags and revalidation (spec 11 §4). */
export const dynamic = "force-dynamic";

/** `/` and `/?page=N` are indexed; any other parameter (filters, sort) makes a `noindex, follow` page (spec 11 §2). */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const keys = Object.keys(await searchParams);
  return keys.some((key) => key !== "page") ? noindex : {};
}

/** FR-CAT-1/2: the catalog, rendered on the server with the movies of the requested page in the HTML. */
export default async function CatalogRoute({ params, searchParams }: Props) {
  const locale = await pageLocale(params);
  const query = toSearchParams(await searchParams);
  const movies = await loadMovieList(
    locale,
    toListQuery(parseFilters(query), parseSort(query.get("sort")), parsePage(query.get("page"))),
  );
  return <CatalogPage movies={movies} />;
}
