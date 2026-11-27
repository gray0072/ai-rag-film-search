import type { AdminCollection, CollectionText } from "@/api/types";

/** Locales of the collection texts, in the order of the editor (I27). */
export const collectionLocales = ["en", "ru", "sv"] as const;

/** The editable state of a collection: texts per locale, members in page order and the slug. */
export interface CollectionDraft {
  slug: string;
  texts: CollectionText[];
  movieIds: string[];
}

export function draftOf(collection: AdminCollection): CollectionDraft {
  return {
    slug: collection.slug,
    texts: collectionLocales.map(
      (locale) =>
        collection.texts.find((text) => text.locale === locale) ?? { locale, title: "", intro: "" },
    ),
    movieIds: collection.items.map((item) => item.movie.id),
  };
}

/** The draft with the member at `index` moved by `offset` (−1 up, +1 down); unchanged at the ends. */
export function moveMember(draft: CollectionDraft, index: number, offset: -1 | 1): CollectionDraft {
  const target = index + offset;
  if (target < 0 || target >= draft.movieIds.length) {
    return draft;
  }
  const movieIds = [...draft.movieIds];
  const [moved] = movieIds.splice(index, 1);
  if (moved !== undefined) {
    movieIds.splice(target, 0, moved);
  }
  return { ...draft, movieIds };
}

export function removeMember(draft: CollectionDraft, movieId: string): CollectionDraft {
  return { ...draft, movieIds: draft.movieIds.filter((id) => id !== movieId) };
}

export function setText(
  draft: CollectionDraft,
  locale: string,
  field: "title" | "intro",
  value: string,
): CollectionDraft {
  return {
    ...draft,
    texts: draft.texts.map((text) => (text.locale === locale ? { ...text, [field]: value } : text)),
  };
}

/** Whether the draft differs from the saved collection. */
export function isDirty(draft: CollectionDraft, collection: AdminCollection): boolean {
  return JSON.stringify(draft) !== JSON.stringify(draftOf(collection));
}

/** The field errors of a validation problem (`texts.ru.intro`, `movieIds`, `slug`), or none. */
export function fieldErrors(error: unknown): Record<string, string[]> {
  if (typeof error !== "object" || error === null || !("errors" in error)) {
    return {};
  }
  const { errors } = error as { errors?: unknown };
  return typeof errors === "object" && errors !== null ? (errors as Record<string, string[]>) : {};
}
