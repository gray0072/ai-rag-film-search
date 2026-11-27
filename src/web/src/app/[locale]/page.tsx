import type { Metadata } from "next";
import { parseFilters, parsePage, parseSort, toListQuery } from "@/features/filters/filters";
import { serverTranslation } from "@/i18n/server";
import { logoPath, catalogMetadata } from "@/seo/metadata";
import { graph, siteJsonLd } from "@/seo/jsonLd";
import { JsonLdScript } from "@/seo/JsonLdScript";
import { absoluteUrl, genrePath, withPage } from "@/seo/urls";
import { loadMovieList } from "@/server/catalog";
import { loadCollectionLinks } from "@/server/content";
import { publicBaseUrl } from "@/server/config";
import { pageLocale, toSearchParams } from "@/server/locale";
import { noindex } from "@/server/metadata";
import { CatalogPage } from "@/views/CatalogPage";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Spec 11 §2: `/` and `/?page=N` are indexed with their own canonical. A single genre filter and nothing else (but the
 * page) is the genre page in other clothes: its canonical points there (FR-SEO-6). Any other filter or a sort makes a
 * `noindex, follow` page.
 */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const locale = await pageLocale(params);
  const query = toSearchParams(await searchParams);
  const page = parsePage(query.get("page"));
  const t = serverTranslation(locale);
  const keys = [...new Set(query.keys())];
  const genres = query.getAll("genres").join(",").split(",").filter(Boolean);

  if (keys.every((key) => key === "page")) {
    return catalogMetadata(t, locale, page);
  }
  if (keys.every((key) => key === "page" || key === "genres") && genres.length === 1) {
    const canonical = absoluteUrl(withPage(genrePath(genres[0] ?? ""), page), locale);
    return { alternates: { canonical } };
  }
  return noindex;
}

/**
 * FR-CAT-1/2: the catalog, rendered on the server with the movies of the requested page in the HTML. The filters make
 * the page dynamic; the API responses are cached under the `catalog` tags (spec 11 §4).
 */
export default async function CatalogRoute({ params, searchParams }: Props) {
  const locale = await pageLocale(params);
  const query = toSearchParams(await searchParams);
  const page = parsePage(query.get("page"));
  // The collections (I27) are linked from the first page of the plain catalog only.
  const plain = [...query.keys()].every((key) => key === "page") && page === 1;
  const [movies, collections] = await Promise.all([
    loadMovieList(locale, toListQuery(parseFilters(query), parseSort(query.get("sort")), page)),
    plain ? loadCollectionLinks(locale) : Promise.resolve([]),
  ]);
  const t = serverTranslation(locale);
  return (
    <>
      <JsonLdScript
        data={graph(
          ...siteJsonLd({
            locale,
            name: t("app.name"),
            description: t("seo.siteDescription"),
            logoUrl: `${publicBaseUrl()}${logoPath}`,
          }),
        )}
      />
      <CatalogPage movies={movies} collections={collections} />
    </>
  );
}
