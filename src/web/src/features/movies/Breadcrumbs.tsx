import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "@/lib/router";

export interface Crumb {
  name: string;
  /** App path; the last crumb (the page itself) has none. */
  to?: string;
}

/** The visible breadcrumb trail of the movie and genre pages; their `BreadcrumbList` JSON-LD has the same items. */
export function Breadcrumbs({ items }: { items: readonly Crumb[] }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("nav.breadcrumb")} className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => (
          <li key={`${String(index)}-${item.name}`} className="inline-flex items-center gap-1">
            {index > 0 && <ChevronRight className="size-3.5" aria-hidden />}
            {item.to ? (
              <Link to={item.to} className="hover:text-foreground hover:underline">
                {item.name}
              </Link>
            ) : (
              <span aria-current="page" className="text-foreground">
                {item.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
