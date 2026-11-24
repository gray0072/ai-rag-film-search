import { Film } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { posterUrl, type PosterSize } from "@/lib/tmdb";

interface PosterProps {
  posterPath: string | null | undefined;
  title: string;
  size?: PosterSize;
  className?: string;
  /** The main image of the page (the movie page's poster, its LCP element): loaded at once, not lazily. */
  priority?: boolean;
}

/** A 2:3 poster from the TMDB image CDN, or a neutral placeholder when there is none (or it fails to load). */
export function Poster({
  posterPath,
  title,
  size = "w342",
  className,
  priority = false,
}: PosterProps) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const src = posterUrl(posterPath, size);

  return (
    <div className={cn("aspect-[2/3] overflow-hidden rounded-md bg-muted", className)}>
      {src && !failed ? (
        // A plain <img> from the TMDB CDN; next/image with a loader for TMDB sizes comes with I24 (spec 11 §9).
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={t("movie.posterAlt", { title })}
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
