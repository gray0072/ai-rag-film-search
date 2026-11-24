import { Film } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { tmdbPosterLoader } from "@/lib/tmdb";

interface PosterProps {
  posterPath: string | null | undefined;
  title: string;
  /** The `sizes` attribute: how wide the poster is drawn, so the browser picks a TMDB size from the `srcset`. */
  sizes?: string;
  className?: string;
  /** The main image of the page (the movie page's poster, its LCP element): loaded at once with high priority. */
  priority?: boolean;
}

/** Grid cards: two columns on phones up to six on wide screens (MovieGrid). */
const cardSizes = "(min-width: 1024px) 180px, (min-width: 640px) 25vw, 45vw";

/**
 * A 2:3 poster from the TMDB image CDN, or a neutral placeholder when there is none (or it fails to load). `next/image`
 * with a loader for the CDN's sizes (spec 11 §9): explicit width and height (no layout shift), a `srcset` of
 * `w185`–`w780`, lazy loading below the fold.
 */
export function Poster({
  posterPath,
  title,
  sizes = cardSizes,
  className,
  priority = false,
}: PosterProps) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  return (
    <div className={cn("aspect-[2/3] overflow-hidden rounded-md bg-muted", className)}>
      {posterPath && !failed ? (
        <Image
          loader={tmdbPosterLoader}
          src={posterPath}
          alt={t("movie.posterAlt", { title })}
          width={500}
          height={750}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          className="size-full object-cover"
          onError={() => {
            setFailed(true);
          }}
        />
      ) : (
        <div
          role="img"
          aria-label={t("movie.noPoster", { title })}
          className="flex size-full items-center justify-center text-muted-foreground"
        >
          <Film className="size-8" aria-hidden />
        </div>
      )}
    </div>
  );
}
