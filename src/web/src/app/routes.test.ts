// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({ revalidateTag }));

const { POST } = await import("./internal/revalidate/route");
const { default: robots, disallowedPaths } = await import("./robots");
const { generateMetadata } = await import("./[locale]/page");
const { tagsToRevalidate } = await import("@/server/cache");

const secret = "a-revalidation-secret-for-tests";
const id = "01a1eaf7-47dc-7022-b15b-d662d0575590";

function revalidate(body: unknown, authorization = `Bearer ${secret}`) {
  return POST(
    new Request("http://web/internal/revalidate", {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  revalidateTag.mockClear();
});

describe("revalidation endpoint (spec 11 §4, FR-SEO-10)", () => {
  it("expires the tags of the changed movies and the lists", async () => {
    vi.stubEnv("WEB_REVALIDATE_SECRET", secret);

    const response = await revalidate({ movies: [id.toUpperCase()], catalog: false });

    expect(response.status).toBe(200);
    // The changed movie's page is fresh on the next request; the lists that show it one request later.
    expect(revalidateTag.mock.calls).toEqual([
      ["movies", "max"],
      [`movie:${id}`, { expire: 0 }],
    ]);
  });

  it("expires the pages of changed collections at once and marks their lists stale", async () => {
    vi.stubEnv("WEB_REVALIDATE_SECRET", secret);

    const response = await revalidate({
      movies: [],
      catalog: false,
      collections: ["swedish-dramas", "swedish-dramas", "old-slug"],
    });

    expect(response.status).toBe(200);
    expect(revalidateTag.mock.calls).toEqual([
      ["collections", "max"],
      ["collection:swedish-dramas", { expire: 0 }],
      ["collection:old-slug", { expire: 0 }],
    ]);
    expect(tagsToRevalidate({ collections: ["Not A Slug"] })).toBeUndefined();
    expect(tagsToRevalidate({ collections: "swedish-dramas" })).toBeUndefined();
  });

  it("expires everything for a catalog change", async () => {
    vi.stubEnv("WEB_REVALIDATE_SECRET", secret);

    await revalidate({ movies: [], catalog: true });

    expect(revalidateTag.mock.calls).toEqual([["catalog", "max"]]);
  });

  it("rejects a wrong or missing secret, and every call without a configured secret", async () => {
    vi.stubEnv("WEB_REVALIDATE_SECRET", secret);
    expect((await revalidate({ catalog: true }, "Bearer wrong")).status).toBe(401);
    expect((await revalidate({ catalog: true }, "")).status).toBe(401);

    vi.stubEnv("WEB_REVALIDATE_SECRET", "");
    expect((await revalidate({ catalog: true })).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a body it does not understand", async () => {
    vi.stubEnv("WEB_REVALIDATE_SECRET", secret);
    expect((await revalidate({ movies: ["not-an-id"] })).status).toBe(400);
    expect(tagsToRevalidate({ movies: Array.from({ length: 501 }, () => id) })).toBeUndefined();
    expect(tagsToRevalidate("catalog")).toBeUndefined();
    expect(tagsToRevalidate({})).toEqual([]);
  });
});

describe("robots.txt (spec 11 §7, §8)", () => {
  it("disallows everything unless the environment allows indexing", () => {
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("keeps private areas out in every locale and names the sitemap when indexing is on", () => {
    vi.stubEnv("SEO_ALLOW_INDEXING", "true");
    vi.stubEnv("SEO_PUBLIC_BASE_URL", "https://demo.filmsearch.test");

    const result = robots();

    expect(result.sitemap).toBe("https://demo.filmsearch.test/sitemap.xml");
    expect(disallowedPaths()).toEqual(
      expect.arrayContaining([
        "/api/",
        "/cart",
        "/ru/cart",
        "/sv/checkout/",
        "/admin",
        "/sv/login",
      ]),
    );
    expect(disallowedPaths()).not.toContain("/search");
  });
});

describe("catalog canonical rules (spec 11 §2)", () => {
  const metadataOf = (query: Record<string, string>) =>
    generateMetadata({
      params: Promise.resolve({ locale: "en" }),
      searchParams: Promise.resolve(query),
    });

  it("indexes the catalog and its pages with their own canonical", async () => {
    vi.stubEnv("SEO_PUBLIC_BASE_URL", "https://demo.filmsearch.test");
    expect((await metadataOf({})).alternates?.canonical).toBe("https://demo.filmsearch.test/");
    expect((await metadataOf({ page: "3" })).alternates?.canonical).toBe(
      "https://demo.filmsearch.test/?page=3",
    );
  });

  it("sends a single genre filter to the genre page and keeps other filters out of the index", async () => {
    vi.stubEnv("SEO_PUBLIC_BASE_URL", "https://demo.filmsearch.test");
    const genre = await metadataOf({ genres: "drama", page: "2" });
    expect(genre.alternates?.canonical).toBe("https://demo.filmsearch.test/genres/drama?page=2");
    expect(genre.robots).toBeUndefined();

    for (const query of [
      { genres: "drama,horror" },
      { genres: "drama", sort: "year" },
      { yearFrom: "1990" },
    ] as Record<string, string>[]) {
      expect((await metadataOf(query)).robots, JSON.stringify(query)).toEqual({
        index: false,
        follow: true,
      });
    }
  });
});
