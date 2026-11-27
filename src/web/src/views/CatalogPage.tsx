"use client";

import { useTransition } from "react";
import { useTranslation } from "react-i18next";
import type { CollectionSummary, MoviePage } from "@/api/types";
import { useSearchParams } from "@/lib/router";
import { EmptyState, PageTitle } from "@/components/StatusMessages";
import { CollectionLinks } from "@/features/collections/CollectionLinks";
import { FilterChips } from "@/features/filters/FilterChips";
import {
  catalogSorts,
  filterChips,
  parseFilters,
  parseSort,
  removeChip,
  writeFilters,
  type MovieFilters,
} from "@/features/filters/filters";
import { FiltersPanel, SelectField } from "@/features/filters/FiltersPanel";
import { MovieCard } from "@/features/movies/MovieCard";
import { firstRow, MovieGrid } from "@/features/movies/MovieGrid";
import { Pagination } from "@/features/movies/Pagination";

const sortKeys = {
  popularity: "catalog.sort.popularity",
  rating: "catalog.sort.rating",
  year: "catalog.sort.year",
  title: "catalog.sort.title",
} as const;

/**
 * FR-CAT-1/2: paged catalog with filters and sorting; all state lives in the URL. The page of movies comes from the
 * server (`app/[locale]/page.tsx`): a filter, sort or page change navigates to the new URL, the server renders it, and
 * the old page stays on screen (dimmed) until the new one arrives.
 */
export function CatalogPage({
  movies,
  collections = [],
}: {
  movies: MoviePage;
  /** Published collections, linked on the first page of the plain catalog (I27). */
  collections?: CollectionSummary[];
}) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const filters = parseFilters(searchParams);
  const sort = parseSort(searchParams.get("sort"));

  const navigate = (params: URLSearchParams) => {
    startTransition(() => {
      setSearchParams(params);
    });
  };

  const applyFilters = (next: MovieFilters) => {
    navigate(writeFilters(searchParams, next));
  };

  const setSort = (value: string) => {
    const params = new URLSearchParams(searchParams);
    params.delete("page");
    if (value === "popularity") {
      params.delete("sort");
    } else {
      params.set("sort", value);
    }
    navigate(params);
  };

  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start">
      <aside className="md:sticky md:top-4 md:w-56 md:shrink-0">
        <h2 className="mb-3 font-semibold">{t("filters.title")}</h2>
        <FiltersPanel
          key={writeFilters(new URLSearchParams(), filters).toString()}
          filters={filters}
          onApply={applyFilters}
        />
      </aside>

      <section className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <PageTitle>{t("catalog.title")}</PageTitle>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t("catalog.total", { total: movies.total })}
            </p>
          </div>
          <div className="w-44">
            <SelectField label={t("catalog.sort.label")} value={sort} onChange={setSort}>
              {catalogSorts.map((value) => (
                <option key={value} value={value}>
                  {t(sortKeys[value])}
                </option>
              ))}
            </SelectField>
          </div>
        </div>

        <CollectionLinks
          collections={collections}
          title={t("collection.links.catalog")}
          id="collections-heading"
        />

        <FilterChips
          chips={filterChips(filters)}
          onRemove={(chip) => {
            applyFilters(removeChip(filters, chip));
          }}
        />

        {movies.items.length === 0 ? (
          <EmptyState>{t("catalog.empty")}</EmptyState>
        ) : (
          <>
            <MovieGrid label={t("catalog.results")} stale={isPending}>
              {movies.items.map((movie, index) => (
                <li key={movie.id}>
                  <MovieCard movie={movie} priority={index < firstRow} />
                </li>
              ))}
            </MovieGrid>
            <Pagination
              page={movies.page}
              pageSize={movies.pageSize}
              total={movies.total}
              onNavigate={navigate}
            />
          </>
        )}
      </section>
    </div>
  );
}
