import { notFound } from "next/navigation";
import { loadMovie, loadSimilarMovies } from "@/server/catalog";
import { pageLocale } from "@/server/locale";
import { MovieDetailsPage } from "@/views/MovieDetailsPage";

interface Props {
  params: Promise<{ locale: string; id: string }>;
}

/** Rendered per request until I24 adds cache tags and revalidation (spec 11 §4). */
export const dynamic = "force-dynamic";

/** FR-CAT-3: the movie page, rendered on the server: title, overview and prices are in the HTML; unknown id → 404. */
export default async function MovieRoute({ params }: Props) {
  const locale = await pageLocale(params);
  const { id } = await params;
  const [movie, similar] = await Promise.all([
    loadMovie(locale, id),
    loadSimilarMovies(locale, id),
  ]);
  if (!movie) {
    notFound();
  }
  return <MovieDetailsPage movie={movie} similar={similar} />;
}
