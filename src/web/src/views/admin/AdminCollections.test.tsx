import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminCollection, AdminCollectionListItem } from "@/api/types";
import { draftOf, moveMember, removeMember } from "@/features/admin/collections";
import { aCart, aMovie, aUser, mockApi, requestsTo } from "@/test/mockApi";
import { renderApp } from "@/test/renderApp";

const admin = aUser({ email: "admin@filmsearch.local", roles: ["admin"] });
const matrix = aMovie();
const stalker = aMovie({ id: "m2", slug: "stalker-1979", title: "Stalker", year: 1979 });
const solaris = aMovie({ id: "m3", slug: "solaris-1972", title: "Solaris", year: 1972 });

function aCollection(overrides: Partial<AdminCollection> = {}): AdminCollection {
  return {
    id: "c1",
    slug: "worlds-that-are-not-what-they-seem",
    slugLocked: false,
    status: "draft",
    theme: "reality is not what it seems",
    texts: [
      {
        locale: "en",
        title: "Worlds that are not what they seem",
        intro: "Start with **The Matrix**.",
      },
      { locale: "ru", title: "Миры, которые не то, чем кажутся", intro: "Начните с **Матрицы**." },
      { locale: "sv", title: "Världar som inte är vad de verkar", intro: "Börja med **Matrix**." },
    ],
    items: [
      { movie: matrix, score: 0.0325 },
      { movie: stalker, score: 0.031 },
      { movie: solaris, score: 0.03 },
    ],
    introPromptId: "collection-intro.v1",
    introError: null,
    createdAt: "2026-11-27T10:00:00Z",
    updatedAt: "2026-11-27T10:00:00Z",
    publishedAt: null,
    ...overrides,
  };
}

const listItem: AdminCollectionListItem = {
  id: "c1",
  slug: "worlds-that-are-not-what-they-seem",
  status: "published",
  title: "Worlds that are not what they seem",
  theme: "reality is not what it seems",
  movieCount: 3,
  updatedAt: "2026-11-27T10:00:00Z",
  publishedAt: "2026-11-27T10:00:00Z",
};

describe("Admin collections", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lists collections and drafts a new one from a theme", async () => {
    const fetchMock = mockApi({
      "GET /api/auth/me": admin,
      "GET /api/cart": aCart(),
      "GET /api/admin/collections": [listItem],
      "POST /api/admin/collections": () => Response.json(aCollection(), { status: 201 }),
      "GET /api/admin/collections/:id": aCollection(),
    });
    const user = userEvent.setup();
    const { router } = renderApp("/admin/collections");

    const nav = await screen.findByRole("navigation", { name: "Admin sections" });
    expect(within(nav).getByRole("link", { name: "Collections" })).toHaveAttribute(
      "href",
      "/admin/collections",
    );
    const row = (
      await screen.findByRole("link", { name: "Worlds that are not what they seem" })
    ).closest("tr");
    expect(within(row as HTMLElement).getByText("Published")).toBeInTheDocument();

    const submit = screen.getByRole("button", { name: "Draft a collection" });
    expect(submit).toBeDisabled();
    await user.type(
      screen.getByRole("textbox", { name: "Theme" }),
      "  reality is not what it seems ",
    );
    await user.click(submit);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/admin/collections/c1");
    });
    const [request] = requestsTo(fetchMock, "/api/admin/collections", "POST");
    expect(await request?.json()).toEqual({ theme: "reality is not what it seems" });
    expect(
      await screen.findByRole("heading", { name: "Worlds that are not what they seem" }),
    ).toBeInTheDocument();
  });

  it("reorders and removes members, saves, and shows the problems of a publication", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    let saved = aCollection();
    const fetchMock = mockApi({
      "GET /api/auth/me": admin,
      "GET /api/cart": aCart(),
      "GET /api/admin/collections/:id": () => saved,
      "PUT /api/admin/collections/:id": async (request: Request) => {
        const body = (await request.json()) as { movieIds: string[] };
        saved = {
          ...saved,
          items: saved.items
            .filter((item) => body.movieIds.includes(item.movie.id))
            .sort((a, b) => body.movieIds.indexOf(a.movie.id) - body.movieIds.indexOf(b.movie.id)),
          updatedAt: "2026-11-27T11:00:00Z",
          introPromptId: null,
        };
        return saved;
      },
      "POST /api/admin/collections/:id/publish": () =>
        Response.json(
          {
            status: 400,
            title: "The collection breaks a rule.",
            errors: { "texts.ru.intro": ["Names movies that are not in the collection: Начало."] },
          },
          { status: 400, headers: { "Content-Type": "application/problem+json" } },
        ),
    });
    const user = userEvent.setup();
    renderApp("/admin/collections/c1");

    const members = await screen.findByRole("list", { name: "Movies" });
    expect(screen.getByText("collection-intro.v1")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Move Stalker (1979) up" }));
    await user.click(screen.getByRole("button", { name: "Remove Solaris (1972)" }));
    expect(
      within(members)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([expect.stringContaining("Stalker"), expect.stringContaining("The Matrix")]);
    // Unsaved changes: publish waits for the save.
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();

    await user.click(save);
    const [request] = requestsTo(fetchMock, "/api/admin/collections/c1", "PUT");
    expect(await request?.json()).toEqual({
      texts: aCollection().texts,
      movieIds: ["m2", "0190a000-0000-7000-8000-000000000001"],
      slug: "worlds-that-are-not-what-they-seem",
    });
    expect(await screen.findByText("a person (edited)")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Publish" }));
    // The problem is listed above the form and next to the Russian intro.
    const problems = await screen.findByRole("alert");
    expect(problems).toHaveTextContent(
      "texts.ru.intro: Names movies that are not in the collection: Начало.",
    );
    expect(screen.getByText("Names movies that are not in the collection: Начало.")).toHaveClass(
      "text-destructive",
    );

    // Delete asks first.
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(confirm).toHaveBeenCalled();
    expect(requestsTo(fetchMock, "/api/admin/collections/c1", "DELETE")).toHaveLength(0);
  });

  it("shows a failed generation, a locked slug and unpublish for a published collection", async () => {
    mockApi({
      "GET /api/auth/me": admin,
      "GET /api/cart": aCart(),
      "GET /api/admin/collections/:id": aCollection({
        status: "published",
        slugLocked: true,
        publishedAt: "2026-11-27T10:00:00Z",
        introError: "The chat provider failed: connection refused",
      }),
    });
    renderApp("/admin/collections/c1");

    expect(await screen.findByText("The model could not write the texts")).toBeInTheDocument();
    expect(screen.getByText("The chat provider failed: connection refused")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "URL slug" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Unpublish" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Write the texts again" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the public page" })).toHaveAttribute(
      "href",
      "/collections/worlds-that-are-not-what-they-seem",
    );
  });
});

describe("collection drafts", () => {
  it("moves and removes members without touching the ends", () => {
    const draft = draftOf(aCollection());
    expect(moveMember(draft, 0, -1)).toBe(draft);
    expect(moveMember(draft, 2, 1)).toBe(draft);
    expect(moveMember(draft, 1, 1).movieIds).toEqual([matrix.id, "m3", "m2"]);
    expect(removeMember(draft, "m2").movieIds).toEqual([matrix.id, "m3"]);
  });
});
