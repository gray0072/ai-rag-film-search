import type { TFunction } from "i18next";
import type { GenreItem } from "@/api/types";

/**
 * The localized intro of a genre page (FR-SEO-6): 2–3 sentences per genre in the i18n resources (`genres.intro.<slug>`),
 * drafted with AI and reviewed by a person; a genre without one (new from TMDB) gets a generic sentence.
 */
export function genreIntro(t: TFunction, genre: GenreItem): string {
  const intros = t("genres.intro", { returnObjects: true }) as Record<string, string | undefined>;
  return intros[genre.slug] ?? t("genres.introFallback", { genre: genre.name });
}
