"use client";

import { ErrorState } from "@/components/StatusMessages";

/** The API failed while a server page was rendered (catalog, movie): the layout stays, the page offers a retry. */
export default function RouteError({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorState onRetry={retry} />;
}
