"use client";

import { createContext, use, type ReactNode } from "react";
import type { GenreItem } from "@/api/types";

const GenresContext = createContext<GenreItem[]>([]);

/** The genres of the page's locale, loaded on the server by the locale layout (also the footer's links). */
export function GenresProvider({ genres, children }: { genres: GenreItem[]; children: ReactNode }) {
  return <GenresContext value={genres}>{children}</GenresContext>;
}

export function useServerGenres(): GenreItem[] {
  return use(GenresContext);
}
