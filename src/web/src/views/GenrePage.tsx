"use client";

import { useTransition } from "react";
import { useTranslation } from "react-i18next";
import type { GenreItem, MoviePage } from "@/api/types";
import { EmptyState, PageTitle } from "@/components/StatusMessages";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/features/movies/Breadcrumbs";
import { MovieCard } from "@/features/movies/MovieCard";
import { firstRow, MovieGrid } from "@/features/movies/MovieGrid";
import { Pagination } from "@/features/movies/Pagination";
import { genreIntro } from "@/lib/genres";
import { genrePath } from "@/lib/paths";
import { Link, useSearchParams } from "@/lib/router";

/**
 * A genre landing page (FR-SEO-6, spec 11 §2): H1, a localized intro, the genre's movies by popularity with real
 * pagination links, and links to the other genres. Rendered on the server (`app/[locale]/genres/[slug]/page.tsx`).
 */
export function GenrePage({
  genre,
  genres,
  movies,
}: {
  genre: GenreItem;
  genres: GenreItem[];
  movies: MoviePage;
}) {
  const { t } = useTranslation();
  const [, setSearchParams] = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const heading = t("seo.genre.name", { genre: genre.name });

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ name: t("nav.catalog"), to: "/" }, { name: genre.name }]} />

      <header className="flex max-w-prose flex-col gap-2">
        <PageTitle>{heading}</PageTitle>
        <p className="leading-relaxed text-muted-foreground">{genreIntro(t, genre)}</p>
        <p className="text-sm text-muted-foreground">
          {t("catalog.total", { total: movies.total })}
        </p>
      </header>

      {movies.items.length === 0 ? (
        <EmptyState>{t("catalog.empty")}</EmptyState>
      ) : (
        <>
          <MovieGrid label={heading} stale={isPending}>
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
            onNavigate={(params) => {
              startTransition(() => {
                setSearchParams(params);
              });
            }}
          />
        </>
      )}

      <section aria-labelledby="other-genres" className="flex flex-col gap-3">
        <h2 id="other-genres" className="text-lg font-semibold">
          {t("genres.other")}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {genres
            .filter((other) => other.slug !== genre.slug)
            .map((other) => (
              <li key={other.slug}>
                <Badge variant="secondary" asChild>
                  <Link to={genrePath(other.slug)}>{other.name}</Link>
                </Badge>
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}
