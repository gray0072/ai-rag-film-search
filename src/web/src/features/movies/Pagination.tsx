import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Link, useAppPath, useSearchParams } from "@/lib/router";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  /** Navigates to the new query string; default: the router (the catalog wraps it in a transition). */
  onNavigate?: (params: URLSearchParams) => void;
}

/**
 * Previous / next links that keep the rest of the query string (filters, sort, query). Real links (`<a href>`), so a
 * crawler finds the later pages of the catalog and of the genre pages without JavaScript (spec 11 §2); a click is
 * handled in the browser like before.
 */
export function Pagination({ page, pageSize, total, onNavigate }: PaginationProps) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const path = useAppPath();
  const pages = Math.max(1, Math.ceil(total / pageSize));

  if (pages <= 1) {
    return null;
  }

  const paramsOf = (next: number) => {
    const params = new URLSearchParams(searchParams);
    if (next <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(next));
    }
    return params;
  };

  const hrefOf = (next: number) => {
    const query = paramsOf(next).toString();
    return query ? `${path}?${query}` : path;
  };

  const goTo = (event: MouseEvent, next: number) => {
    event.preventDefault();
    (onNavigate ?? setSearchParams)(paramsOf(next));
    window.scrollTo({ top: 0 });
  };

  const step = (next: number, rel: "prev" | "next", label: ReactNode) =>
    next < 1 || next > pages ? (
      <Button variant="outline" size="sm" disabled>
        {label}
      </Button>
    ) : (
      <Button variant="outline" size="sm" asChild>
        <Link
          to={hrefOf(next)}
          rel={rel}
          onClick={(event) => {
            goTo(event, next);
          }}
        >
          {label}
        </Link>
      </Button>
    );

  return (
    <nav aria-label={t("pagination.label")} className="flex items-center justify-center gap-3">
      {step(
        page - 1,
        "prev",
        <>
          <ChevronLeft aria-hidden />
          {t("pagination.previous")}
        </>,
      )}
      <span className="text-sm text-muted-foreground">
        {t("pagination.status", { page, pages })}
      </span>
      {step(
        page + 1,
        "next",
        <>
          {t("pagination.next")}
          <ChevronRight aria-hidden />
        </>,
      )}
    </nav>
  );
}
