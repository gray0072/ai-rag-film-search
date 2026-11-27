"use client";

import { useTranslation } from "react-i18next";
import type { CollectionDetails } from "@/api/types";
import { PageTitle } from "@/components/StatusMessages";
import { CollectionIntro } from "@/features/collections/CollectionIntro";
import { Breadcrumbs } from "@/features/movies/Breadcrumbs";
import { MovieCard } from "@/features/movies/MovieCard";
import { firstRow, MovieGrid } from "@/features/movies/MovieGrid";

/**
 * A collection page (FR-SEO-13, spec 11 §2): H1 with the title, the intro an editor reviewed, and the member movies in
 * the editor's order with their prices. Rendered on the server (`app/[locale]/collections/[slug]/page.tsx`); the
 * breadcrumbs match the page's `BreadcrumbList` JSON-LD.
 */
export function CollectionPage({ collection }: { collection: CollectionDetails }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ name: t("nav.catalog"), to: "/" }, { name: collection.title }]} />

      <header className="flex max-w-prose flex-col gap-3">
        <PageTitle>{collection.title}</PageTitle>
        <CollectionIntro intro={collection.intro} />
        <p className="text-sm text-muted-foreground">
          {t("collection.total", { total: collection.movies.length })}
        </p>
      </header>

      <MovieGrid label={t("collection.movies")}>
        {collection.movies.map((movie, index) => (
          <li key={movie.id}>
            <MovieCard movie={movie} priority={index < firstRow} />
          </li>
        ))}
      </MovieGrid>
    </div>
  );
}
