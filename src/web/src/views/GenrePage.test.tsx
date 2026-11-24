import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aCart, aMovie, genres, mockApi, requestsTo } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

function stubGenre() {
  return mockApi({
    "GET /api/genres": genres,
    "GET /api/cart": aCart(),
    "GET /api/movies": (request: Request) => {
      const page = Number(new URL(request.url).searchParams.get("page") ?? "1");
      return {
        items: [aMovie({ title: page === 1 ? "The Matrix" : "Heat" })],
        page,
        pageSize: 20,
        total: 45,
      };
    },
  });
}

describe("GenrePage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the genre's intro, its movies by popularity and links to the other genres", async () => {
    const fetchMock = stubGenre();
    renderApp("/genres/drama");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Drama movies" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Dramas are movies about people/)).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Drama movies" });
    expect(within(list).getByRole("link", { name: /The Matrix/ })).toHaveAttribute(
      "href",
      "/movies/the-matrix-1999",
    );

    const query = new URL(requestsTo(fetchMock, "/api/movies")[0]?.url ?? "http://x").searchParams;
    expect(query.get("genres")).toBe("drama");
    expect(query.get("sort")).toBe("popularity");

    const others = screen.getByRole("region", { name: "Other genres" });
    expect(within(others).getByRole("link", { name: "Action" })).toHaveAttribute(
      "href",
      "/genres/action",
    );
    expect(within(others).queryByRole("link", { name: "Drama" })).not.toBeInTheDocument();
  });

  it("pages with real links in the page's language", async () => {
    stubGenre();
    const user = userEvent.setup();
    renderApp("/ru/genres/drama");

    const pages = await screen.findByRole("navigation", { name: "Страницы" });
    const next = within(pages).getByRole("link", { name: "Вперёд" });
    expect(next).toHaveAttribute("href", "/ru/genres/drama?page=2");
    await user.click(next);

    expect(await screen.findByRole("link", { name: /Heat/ })).toBeInTheDocument();
  });

  it("shows the not found page for an unknown genre", async () => {
    stubGenre();
    renderApp("/genres/no-such-genre");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
  });
});
