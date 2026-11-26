"use client";

import { useTranslation } from "react-i18next";
import type { PersonDetails, PersonMovie } from "@/api/types";
import { PageTitle } from "@/components/StatusMessages";
import { Breadcrumbs } from "@/features/movies/Breadcrumbs";
import { MovieCard } from "@/features/movies/MovieCard";
import { firstRow, MovieGrid } from "@/features/movies/MovieGrid";

/**
 * A person page (FR-SEO-12, spec 11 §2): H1 with the name, an intro, and the person's movies grouped by role (director,
 * writer, actor with the character), newest first. Rendered on the server (`app/[locale]/people/[slug]/page.tsx`); the
 * breadcrumbs match the page's `BreadcrumbList` JSON-LD.
 */
export function PersonPage({ person }: { person: PersonDetails }) {
  const { t } = useTranslation();
  const sections = [
    { id: "directed", title: t("person.directed"), movies: person.directed },
    { id: "written", title: t("person.written"), movies: person.written },
    { id: "cast", title: t("person.cast"), movies: person.cast },
  ].filter((section) => section.movies.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ name: t("nav.catalog"), to: "/" }, { name: person.name }]} />

      <header className="flex max-w-prose flex-col gap-2">
        <PageTitle>{person.name}</PageTitle>
        <p className="leading-relaxed text-muted-foreground">
          {t("person.intro", { name: person.name })}
        </p>
        <p className="text-sm text-muted-foreground">
          {t("person.total", { total: person.movieCount })}
        </p>
      </header>

      {sections.map((section, index) => (
        <section
          key={section.id}
          aria-labelledby={`person-${section.id}`}
          className="flex flex-col gap-4"
        >
          <h2 id={`person-${section.id}`} className="text-lg font-semibold">
            {section.title}
          </h2>
          <PersonMovies label={section.title} movies={section.movies} first={index === 0} />
        </section>
      ))}
    </div>
  );
}

function PersonMovies({
  label,
  movies,
  first,
}: {
  label: string;
  movies: PersonMovie[];
  first: boolean;
}) {
  const { t } = useTranslation();
  return (
    <MovieGrid label={label}>
      {movies.map(({ movie, character }, index) => (
        <li key={movie.id}>
          <MovieCard movie={movie} priority={first && index < firstRow}>
            {character && (
              <p className="text-sm text-muted-foreground">
                {t("person.character", { character })}
              </p>
            )}
          </MovieCard>
        </li>
      ))}
    </MovieGrid>
  );
}
