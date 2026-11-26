import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PersonDetails } from "@/api/types";
import { aCart, aMovie, mockApi, requestsTo } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

function aPerson(overrides: Partial<PersonDetails> = {}): PersonDetails {
  const matrix = aMovie();
  const speedRacer = aMovie({
    id: "m2",
    slug: "speed-racer-2008",
    title: "Speed Racer",
    year: 2008,
  });
  return {
    id: "p1",
    slug: "lana-wachowski",
    tmdbId: 172069,
    name: "Lana Wachowski",
    movieCount: 2,
    directed: [
      { movie: speedRacer, character: null },
      { movie: matrix, character: null },
    ],
    written: [{ movie: matrix, character: null }],
    cast: [],
    ...overrides,
  };
}

describe("PersonPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the person's movies by role with links to the movie pages", async () => {
    const fetchMock = mockApi({ "GET /api/people/:slug": aPerson(), "GET /api/cart": aCart() });
    renderApp("/people/lana-wachowski");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Lana Wachowski" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Movies in the catalog: 2")).toBeInTheDocument();
    const directed = screen.getByRole("list", { name: "Director" });
    expect(
      within(directed)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["Speed Racer", "The Matrix"]);
    expect(within(directed).getByRole("link", { name: /Speed Racer/ })).toHaveAttribute(
      "href",
      "/movies/speed-racer-2008",
    );
    expect(screen.getByRole("list", { name: "Writer" })).toBeInTheDocument();
    // A role without movies has no section.
    expect(screen.queryByRole("heading", { name: "Actor" })).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, "/api/people/lana-wachowski")).toHaveLength(1);
  });

  it("shows the characters of an actor in the page's language", async () => {
    mockApi({
      "GET /api/people/:slug": aPerson({
        slug: "keanu-reeves",
        name: "Keanu Reeves",
        directed: [],
        written: [],
        cast: [{ movie: aMovie({ title: "Матрица" }), character: "Neo" }],
        movieCount: 1,
      }),
      "GET /api/cart": aCart(),
    });
    renderApp("/ru/people/keanu-reeves");

    const cast = await screen.findByRole("list", { name: "Актёрские работы" });
    expect(within(cast).getByText("роль: Neo")).toBeInTheDocument();
    expect(within(cast).getByRole("link", { name: /Матрица/ })).toHaveAttribute(
      "href",
      "/ru/movies/the-matrix-1999",
    );
  });

  it("shows the not found page for an unknown person", async () => {
    mockApi({ "GET /api/cart": aCart() });
    renderApp("/people/nobody");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
  });
});
