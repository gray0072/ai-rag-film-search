import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { components } from "@/api/schema";
import { aCart, aMovie, mockApi, problem, requestsTo } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

const movie = aMovie();

function details(): components["schemas"]["MovieDetails"] {
  return {
    ...movie,
    tmdbId: 603,
    imdbId: "tt0133093",
    originalLanguage: "en",
    releaseDate: "1999-03-31",
    tagline: "Welcome to the Real World.",
    backdropPath: null,
    keywords: ["simulation"],
    directors: [{ id: "d1", slug: "lana-wachowski", name: "Lana Wachowski" }],
    writers: [],
    cast: [{ id: "c1", slug: "keanu-reeves", name: "Keanu Reeves", character: "Neo" }],
  };
}

describe("MovieDetailsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the details and adds the rental to the cart", async () => {
    const fetchMock = mockApi({
      "GET /api/movies/by-slug/:slug": details(),
      "GET /api/movies/:id": details(),
      "GET /api/movies/:id/similar": [
        { movie: aMovie({ id: "other", title: "Dark City" }), score: 0.9 },
      ],
      "GET /api/cart": aCart(),
      "GET /api/library": [],
      "POST /api/cart/items": aCart([{ movieId: movie.id, offerType: "rent", rentalHours: 48 }]),
    });
    const user = userEvent.setup();
    renderApp(`/movies/${movie.slug}`);

    expect(
      await screen.findByRole("heading", { level: 1, name: /The Matrix/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Welcome to the Real World.")).toBeInTheDocument();
    // Credits link to the person pages (I26).
    expect(screen.getByRole("link", { name: "Lana Wachowski" })).toHaveAttribute(
      "href",
      "/people/lana-wachowski",
    );
    expect(screen.getByRole("link", { name: "Keanu Reeves" })).toHaveAttribute(
      "href",
      "/people/keanu-reeves",
    );
    // TMDB sizes straight from the CDN (spec 11 §9), the LCP image loaded at once.
    const poster = screen.getByRole("img", { name: "Poster of The Matrix" });
    expect(poster.getAttribute("srcset")).toContain("https://image.tmdb.org/t/p/w500/matrix.jpg");
    expect(poster).toHaveAttribute("fetchpriority", "high");
    expect(poster).toHaveAttribute("loading", "eager");
    const similar = await screen.findByRole("list", { name: "Similar movies" });
    expect(within(similar).getByText("Dark City")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Rent for 48 h, $3.99" }));

    const [request] = requestsTo(fetchMock, "/api/cart/items", "POST");
    expect(await request?.clone().json()).toEqual({ movieId: movie.id, offerType: "rent" });
    expect(await screen.findByText("This movie is in your cart.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rent for 48 h, $3.99" })).toBeDisabled();
    // The header badge follows the cart without a refetch.
    expect(screen.getByRole("link", { name: "Cart, items: 1" })).toBeInTheDocument();
  });

  it("shows the API's refusal in the UI language", async () => {
    mockApi({
      "GET /api/movies/by-slug/:slug": details(),
      "GET /api/movies/:id": details(),
      "GET /api/cart": aCart(),
      "GET /api/library": [],
      "POST /api/cart/items": problem(409, "alreadyRented"),
    });
    const user = userEvent.setup();
    renderApp(`/movies/${movie.slug}`);

    await user.click(await screen.findByRole("button", { name: "Rent for 48 h, $3.99" }));

    expect(await screen.findByText("You are already renting this movie.")).toBeInTheDocument();
  });

  it("hides the offers of an owned movie", async () => {
    mockApi({
      "GET /api/movies/by-slug/:slug": details(),
      "GET /api/movies/:id": details(),
      "GET /api/cart": aCart(),
      "GET /api/library": [
        {
          movieId: movie.id,
          title: movie.title,
          year: 1999,
          posterPath: null,
          type: "owned",
          validFrom: "2026-11-18T10:00:00Z",
          validUntil: null,
          orderId: "o1",
        },
      ],
    });
    renderApp(`/movies/${movie.slug}`);

    expect(await screen.findByText("This movie is in your library.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Buy for/ })).not.toBeInTheDocument();
  });

  it("links the genres to their pages and shows the breadcrumb trail", async () => {
    mockApi({
      "GET /api/movies/by-slug/:slug": details(),
      "GET /api/movies/:id": details(),
      "GET /api/cart": aCart(),
      "GET /api/library": [],
    });
    renderApp(`/sv/movies/${movie.slug}`);

    await screen.findByRole("heading", { level: 1, name: /The Matrix/ });
    const info = screen.getByRole("article");
    expect(within(info).getByRole("link", { name: "Science Fiction" })).toHaveAttribute(
      "href",
      "/sv/genres/science-fiction",
    );
    const trail = screen.getByRole("navigation", { name: "Brödsmulor" });
    expect(within(trail).getByRole("link", { name: "Katalog" })).toHaveAttribute("href", "/sv");
    expect(within(trail).getByRole("link", { name: "Science Fiction" })).toHaveAttribute(
      "href",
      "/sv/genres/science-fiction",
    );
    expect(within(trail).getByText("The Matrix")).toHaveAttribute("aria-current", "page");
  });

  it("shows the not found page for an unknown slug", async () => {
    mockApi({ "GET /api/cart": aCart() });
    renderApp("/movies/no-such-movie-1999");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
  });

  it("shows the not found page for an unknown movie", async () => {
    mockApi({ "GET /api/cart": aCart() });
    renderApp("/movies/0190a000-0000-7000-8000-00000000dead");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
  });
});
