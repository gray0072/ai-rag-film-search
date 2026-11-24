import { api } from "@/api/client";
import { useServerGenres } from "./GenresProvider";

/**
 * Genres change rarely; the names follow the UI language (refetched on a language switch). The list the server loaded
 * for the page (the footer's) is the initial data: the filter panel has its genres in the HTML and does not grow after
 * hydration (no layout shift, I24).
 */
export function useGenres() {
  const initial = useServerGenres();
  return api.useQuery("get", "/api/genres", undefined, {
    staleTime: 10 * 60_000,
    ...(initial.length > 0 && { initialData: initial }),
  });
}
