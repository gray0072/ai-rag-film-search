"use client";

import { Layers } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { CollectionSummary } from "@/api/types";
import { Link } from "@/lib/router";
import { collectionPath } from "@/lib/paths";

/**
 * Links to published collections (I27): on the catalog (all of them) and on a movie page (those with the movie), so
 * crawlers and visitors find the collection pages. Nothing is shown without collections.
 */
export function CollectionLinks({
  collections,
  title,
  id,
}: {
  collections: readonly CollectionSummary[];
  title: string;
  id: string;
}) {
  const { t } = useTranslation();
  if (collections.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {collections.map((collection) => (
          <li key={collection.id}>
            <Link
              to={collectionPath(collection.slug)}
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Layers className="size-3.5 text-muted-foreground" aria-hidden />
              {collection.title}
              <span className="text-xs text-muted-foreground">
                {t("collection.count", { count: collection.movieCount })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
