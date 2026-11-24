import { Suspense, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A page that is a client component (search, cart, chat, …) inside the server layout. Such pages read the query
 * string, which a prerendered page knows only in the browser, so they render below a Suspense boundary: the HTML has
 * the layout and this placeholder, the browser fills in the page.
 */
export function ClientPage({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-3">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-24 w-full" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
