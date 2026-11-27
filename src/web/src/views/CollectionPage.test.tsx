import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CollectionDetails, CollectionSummary, MovieDetails } from "@/api/types";
import { aCart, aMovie, mockApi, requestsTo } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

const stalker = aMovie({ id: "m2", slug: "stalker-1979", title: "Stalker", year: 1979 });

function aCollection(overrides: Partial<CollectionDetails> = {}): CollectionDetails {
  return {
    id: "c1",
    slug: "worlds-that-are-not-what-they-seem",
    title: "Worlds that are not what they seem",
    intro:
      "Movies that ask what is real.\n\nStart with **The Matrix**, then <b>try</b> **Stalker**.",
    movies: [aMovie(), stalker],
    updatedAt: "2026-11-27T10:00:00Z",
    ...overrides,
  };
}

const summary: CollectionSummary = {
  id: "c1",
  slug: "worlds-that-are-not-what-they-seem",
  title: "Worlds that are not what they seem",
  movieCount: 2,
  posterPaths: ["/matrix.jpg"],
  updatedAt: "2026-11-27T10:00:00Z",
};

describe("CollectionPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the title, the intro with bold movie titles as text and the movies with links", async () => {
    const fetchMock = mockApi({
      "GET /api/collections/:slug": aCollection(),
      "GET /api/cart": aCart(),
    });
    renderApp("/collections/worlds-that-are-not-what-they-seem");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Worlds that are not what they seem" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Movies that ask what is real.")).toBeInTheDocument();
    // Movie titles in **bold** are strong text; anything that looks like HTML stays text.
    const bold = screen.getAllByText((_, element) => element?.tagName === "STRONG");
    expect(bold.map((element) => element.textContent)).toEqual(["The Matrix", "Stalker"]);
    expect(screen.getByText(/<b>try<\/b>/)).toBeInTheDocument();
    expect(screen.getByText("Movies in this collection: 2")).toBeInTheDocument();

    const movies = screen.getByRole("list", { name: "Movies of the collection" });
    expect(within(movies).getByRole("link", { name: /Stalker/ })).toHaveAttribute(
      "href",
      "/movies/stalker-1979",
    );
    const breadcrumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(breadcrumbs).getByRole("link", { name: "Catalog" })).toHaveAttribute("href", "/");
    expect(
      requestsTo(fetchMock, "/api/collections/worlds-that-are-not-what-they-seem"),
    ).toHaveLength(1);
  });

  it("asks the API in the page's language", async () => {
    const fetchMock = mockApi({
      "GET /api/collections/:slug": aCollection({ title: "Миры, которые не то, чем кажутся" }),
      "GET /api/cart": aCart(),
    });
    renderApp("/ru/collections/worlds-that-are-not-what-they-seem");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Миры, которые не то, чем кажутся" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Фильмов в подборке: 2")).toBeInTheDocument();
    const [request] = requestsTo(fetchMock, "/api/collections/worlds-that-are-not-what-they-seem");
    expect(request?.headers.get("Accept-Language")).toBe("ru");
  });

  it("is not found for a draft or an unknown slug", async () => {
    mockApi({ "GET /api/cart": aCart() });
    renderApp("/collections/a-draft");

    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  });

  it("is linked from the catalog and from the pages of its movies", async () => {
    const movie: MovieDetails = {
      ...aMovie(),
      tmdbId: 603,
      imdbId: "tt0133093",
      originalLanguage: "en",
      releaseDate: "1999-03-31",
      tagline: null,
      backdropPath: null,
      keywords: [],
      directors: [],
      writers: [],
      cast: [],
    };
    const fetchMock = mockApi({
      "GET /api/collections": [summary],
      "GET /api/movies": { items: [aMovie()], page: 1, pageSize: 24, total: 1 },
      "GET /api/movies/by-slug/:slug": movie,
      "GET /api/movies/:id": movie,
      "GET /api/cart": aCart(),
    });
    const { unmount } = renderApp("/");

    const catalog = await screen.findByRole("region", { name: "Collections" });
    expect(
      within(catalog).getByRole("link", { name: /Worlds that are not what they seem/ }),
    ).toHaveAttribute("href", "/collections/worlds-that-are-not-what-they-seem");
    expect(within(catalog).getByText("2 movies")).toBeInTheDocument();
    unmount();

    renderApp("/movies/the-matrix-1999");
    const links = await screen.findByRole("region", { name: "In collections" });
    expect(within(links).getByRole("link", { name: /Worlds that are not/ })).toBeInTheDocument();
    const [, forMovie] = requestsTo(fetchMock, "/api/collections");
    expect(new URL(forMovie?.url ?? "").searchParams.get("movieId")).toBe(movie.id);
  });

  it("links no collections on a filtered catalog", async () => {
    const fetchMock = mockApi({
      "GET /api/collections": [summary],
      "GET /api/movies": { items: [aMovie()], page: 1, pageSize: 24, total: 1 },
      "GET /api/cart": aCart(),
    });
    renderApp("/?genres=drama");

    expect(await screen.findByRole("heading", { name: "The Matrix" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Collections" })).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, "/api/collections")).toHaveLength(0);
  });
});
