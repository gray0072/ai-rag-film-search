import type { ReactNode } from "react";
import type { GenreItem } from "@/api/types";
import { GenresProvider } from "@/features/filters/GenresProvider";
import { Footer } from "./Footer";
import { Header } from "./Header";

/**
 * Header, page and footer. A server component: the header and the footer are client islands. The footer links every
 * genre page (I24), loaded on the server by the locale layout so the links are in the HTML.
 */
export function AppLayout({
  children,
  genres = [],
}: {
  children: ReactNode;
  genres?: GenreItem[];
}) {
  return (
    <GenresProvider genres={genres}>
      <div className="flex min-h-svh flex-col">
        <Header />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <Footer genres={genres} />
      </div>
    </GenresProvider>
  );
}
