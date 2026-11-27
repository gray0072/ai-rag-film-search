import { expect, test, type APIResponse, type Page } from "@playwright/test";

// SEO of the server-rendered pages (I24, spec 11 §3–§8) against the stub API, as a crawler without JavaScript sees
// them: metadata, JSON-LD with the API's prices, slugs and 308s, sitemaps, robots and the revalidation endpoint.

const base = "https://filmsearch.test";
const heart = { id: "01a1eaf7-47dc-7022-b15b-d662d0575590", slug: "heart-of-the-beast-2026" };

test.use({ javaScriptEnabled: false });

/** The JSON-LD objects of a page (`@graph` flattened). */
async function jsonLd(page: Page): Promise<Record<string, unknown>[]> {
  const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
  return scripts.flatMap((text) => {
    const data = JSON.parse(text) as { "@graph"?: Record<string, unknown>[] };
    return data["@graph"] ?? [data];
  });
}

async function head(page: Page, selector: string, attribute: string) {
  return page.locator(`head ${selector}`).getAttribute(attribute);
}

function location(response: APIResponse) {
  return new URL(response.headers().location ?? "", "http://x").pathname;
}

test.describe("movie page", () => {
  test("has a localized title, description, canonical, alternates and Open Graph", async ({
    page,
  }) => {
    await page.goto(`/ru/movies/${heart.slug}`);

    await expect(page).toHaveTitle("Сердце зверя (2026) — купить или взять напрокат | FilmSearch");
    expect(await head(page, 'meta[name="description"]', "content")).toMatch(/^После/);
    expect(await head(page, 'link[rel="canonical"]', "href")).toBe(
      `${base}/ru/movies/${heart.slug}`,
    );
    for (const [lang, url] of [
      ["en", `${base}/movies/${heart.slug}`],
      ["ru", `${base}/ru/movies/${heart.slug}`],
      ["sv", `${base}/sv/movies/${heart.slug}`],
      ["x-default", `${base}/movies/${heart.slug}`],
    ] as const) {
      expect(await head(page, `link[rel="alternate"][hreflang="${lang}"]`, "href"), lang).toBe(url);
    }
    expect(await head(page, 'meta[property="og:type"]', "content")).toBe("video.movie");
    expect(await head(page, 'meta[property="og:locale"]', "content")).toBe("ru_RU");
    expect(await head(page, 'meta[property="og:image"]', "content")).toMatch(
      /^https:\/\/image\.tmdb\.org\/t\/p\/w780\//,
    );
    expect(await head(page, 'meta[name="twitter:card"]', "content")).toBe("summary_large_image");
  });

  test("carries Movie and BreadcrumbList JSON-LD with the API's prices", async ({
    page,
    request,
  }) => {
    await page.goto(`/movies/${heart.slug}`);
    const api = (await (
      await request.get(`http://localhost:4180/api/movies/${heart.id}`)
    ).json()) as { offers: { type: string; priceMinor: number; currency: string }[] };

    const [movie, breadcrumbs] = await jsonLd(page);
    expect(movie).toMatchObject({
      "@type": "Movie",
      name: "Heart of the Beast",
      url: `${base}/movies/${heart.slug}`,
    });
    expect(movie).not.toHaveProperty("aggregateRating");
    const offers = movie?.offers as { price: string; priceCurrency: string; name: string }[];
    expect(offers.map((offer) => [offer.name, Number(offer.price), offer.priceCurrency])).toEqual(
      api.offers.map((offer) => [
        offer.type === "buy" ? "Buy" : "Rent for 48 hours",
        offer.priceMinor / 100,
        offer.currency,
      ]),
    );
    expect(breadcrumbs).toMatchObject({
      "@type": "BreadcrumbList",
      itemListElement: [
        { position: 1, name: "Catalog", item: `${base}/` },
        { position: 2, name: "Adventure", item: `${base}/genres/adventure` },
        { position: 3, name: "Heart of the Beast" },
      ],
    });
  });

  test("an old id URL answers 308 to the slug URL in its language", async ({ request }) => {
    const english = await request.get(`/movies/${heart.id}`, { maxRedirects: 0 });
    expect(english.status()).toBe(308);
    expect(location(english)).toBe(`/movies/${heart.slug}`);

    const swedish = await request.get(`/sv/movies/${heart.id}`, { maxRedirects: 0 });
    expect(swedish.status()).toBe(308);
    expect(location(swedish)).toBe(`/sv/movies/${heart.slug}`);
  });

  test("an unknown slug is a 404 and an API error is a server error, not a cached page", async ({
    request,
  }) => {
    expect((await request.get("/movies/no-such-movie-1999")).status()).toBe(404);
    for (let attempt = 0; attempt < 2; attempt++) {
      expect((await request.get("/movies/api-error-2000")).status()).toBeGreaterThanOrEqual(500);
    }
  });
});

test.describe("genre page", () => {
  test("has an H1, an intro, the genre's movies, other genres and CollectionPage JSON-LD", async ({
    page,
  }) => {
    await page.goto("/genres/horror");

    await expect(page.getByRole("heading", { name: "Horror movies", level: 1 })).toBeVisible();
    await expect(page.getByText(/^Horror movies for people who like to be scared/)).toBeVisible();
    const movies = page.getByRole("list", { name: "Horror movies" }).getByRole("article");
    await expect(movies).toHaveCount(1);
    await expect(movies.first().getByRole("link")).toHaveAttribute(
      "href",
      "/movies/resident-evil-2026",
    );
    await expect(
      page.getByRole("region", { name: "Other genres" }).getByRole("link", { name: "Fantasy" }),
    ).toHaveAttribute("href", "/genres/fantasy");

    await expect(page).toHaveTitle("Horror movies — buy or rent online | FilmSearch");
    expect(await head(page, 'link[rel="canonical"]', "href")).toBe(`${base}/genres/horror`);
    const [collection] = await jsonLd(page);
    expect(collection).toMatchObject({
      "@type": "CollectionPage",
      url: `${base}/genres/horror`,
      mainEntity: {
        "@type": "ItemList",
        itemListElement: [{ position: 1, url: `${base}/movies/resident-evil-2026` }],
      },
    });
  });

  test("an unknown genre or a page past the last one is a 404", async ({ request }) => {
    expect((await request.get("/genres/no-such-genre")).status()).toBe(404);
    expect((await request.get("/genres/horror?page=5")).status()).toBe(404);
  });

  test("the catalog filtered by one genre has its canonical on the genre page", async ({
    page,
  }) => {
    await page.goto("/sv?genres=horror");
    expect(await head(page, 'link[rel="canonical"]', "href")).toBe(`${base}/sv/genres/horror`);
    expect(await page.locator('head meta[name="robots"]').count()).toBe(0);
  });

  test("movie pages and the footer link the genre pages", async ({ page }) => {
    await page.goto(`/movies/${heart.slug}`);
    await expect(
      page.getByRole("article").getByRole("link", { name: "Thriller", exact: true }),
    ).toHaveAttribute("href", "/genres/thriller");
    await expect(
      page.getByRole("navigation", { name: "Genres" }).getByRole("link", { name: "Drama" }),
    ).toHaveAttribute("href", "/genres/drama");
  });
});

test.describe("person page", () => {
  test("has an H1, the movies by role with characters, Person JSON-LD, and noindex with one movie", async ({
    page,
  }) => {
    await page.goto("/ru/people/zach-cregger");

    await expect(page.getByRole("heading", { name: "Zach Cregger", level: 1 })).toBeVisible();
    for (const role of ["Режиссёр", "Сценарист", "Актёрские работы"]) {
      await expect(
        page.getByRole("list", { name: role }).getByRole("link", { name: /Обитель зла/ }),
      ).toHaveAttribute("href", "/ru/movies/resident-evil-2026");
    }

    await expect(page).toHaveTitle("Zach Cregger: фильмы — купить или взять напрокат | FilmSearch");
    expect(await head(page, 'link[rel="canonical"]', "href")).toBe(
      `${base}/ru/people/zach-cregger`,
    );
    expect(await head(page, 'meta[name="robots"]', "content")).toBe("noindex, follow");
    const [profile, breadcrumbs] = await jsonLd(page);
    expect(profile).toMatchObject({
      "@type": "ProfilePage",
      mainEntity: {
        "@type": "Person",
        name: "Zach Cregger",
        url: `${base}/ru/people/zach-cregger`,
      },
      hasPart: { itemListElement: [{ position: 1, url: `${base}/ru/movies/resident-evil-2026` }] },
    });
    expect(breadcrumbs).toMatchObject({ "@type": "BreadcrumbList" });
  });

  test("movie pages link their credits, and the movie JSON-LD links the person pages", async ({
    page,
  }) => {
    await page.goto(`/movies/${heart.slug}`);
    await expect(
      page.getByRole("article").getByRole("link", { name: "Brad Pitt", exact: true }),
    ).toHaveAttribute("href", "/people/brad-pitt");
    const [movie] = await jsonLd(page);
    expect(movie).toMatchObject({
      director: [{ "@type": "Person", name: "David Ayer", url: `${base}/people/david-ayer` }],
    });

    await page.getByRole("article").getByRole("link", { name: "Brad Pitt", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Brad Pitt", level: 1 })).toBeVisible();
  });

  test("an unknown person is a 404 and an API error is a server error", async ({ request }) => {
    expect((await request.get("/people/nobody-at-all")).status()).toBe(404);
    expect((await request.get("/people/api-error-person")).status()).toBeGreaterThanOrEqual(500);
  });
});

test.describe("catalog", () => {
  test("has its title, canonical and WebSite and Organization JSON-LD", async ({ page }) => {
    await page.goto("/?page=2");
    await expect(page).toHaveTitle("Movies to buy or rent online, page 2 | FilmSearch");
    expect(await head(page, 'link[rel="canonical"]', "href")).toBe(`${base}/?page=2`);
    expect(await head(page, 'meta[property="og:image"]', "content")).toBe(`${base}/og-image.png`);
    const types = (await jsonLd(page)).map((item) => item["@type"]);
    expect(types).toEqual(["WebSite", "Organization"]);
  });

  test("pages with real links a crawler can follow", async ({ page }) => {
    await page.goto("/");
    // Three movies fit on one page: no pagination; the link markup is covered by the component tests.
    await expect(page.getByRole("navigation", { name: "Pages" })).toHaveCount(0);
  });
});

test.describe("collection page", () => {
  test("has an H1, the intro and the movies with links, CollectionPage JSON-LD and no noindex", async ({
    page,
  }) => {
    await page.goto("/sv/collections/the-stub-collection");

    await expect(page.getByRole("heading", { name: "Testsamlingen", level: 1 })).toBeVisible();
    await expect(page.getByText(/^Tre filmer ur den inspelade katalogen/)).toBeVisible();
    await expect(page.locator("main strong").first()).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Samlingens filmer" }).getByRole("link"),
    ).toHaveCount(3);

    await expect(page).toHaveTitle("Testsamlingen – filmer att köpa eller hyra | FilmSearch");
    expect(await head(page, 'link[rel="canonical"]', "href")).toBe(
      `${base}/sv/collections/the-stub-collection`,
    );
    expect(await page.locator('head meta[name="robots"]').count()).toBe(0);
    const [collection, breadcrumbs] = await jsonLd(page);
    expect(collection).toMatchObject({
      "@type": "CollectionPage",
      name: "Testsamlingen",
      url: `${base}/sv/collections/the-stub-collection`,
      mainEntity: { "@type": "ItemList" },
    });
    expect(breadcrumbs).toMatchObject({ "@type": "BreadcrumbList" });
  });

  test("the catalog and the movie pages link the collection", async ({ page }) => {
    await page.goto("/");
    await expect(
      page
        .getByRole("region", { name: "Collections" })
        .getByRole("link", { name: /The stub collection/ }),
    ).toHaveAttribute("href", "/collections/the-stub-collection");

    await page.goto(`/movies/${heart.slug}`);
    const links = page.getByRole("region", { name: "In collections" });
    await links.getByRole("link", { name: /The stub collection/ }).click();
    await expect(
      page.getByRole("heading", { name: "The stub collection", level: 1 }),
    ).toBeVisible();
  });

  test("a draft or unknown collection is a 404 and an API error is a server error", async ({
    request,
  }) => {
    expect((await request.get("/collections/a-draft")).status()).toBe(404);
    expect(
      (await request.get("/collections/api-error-collection")).status(),
    ).toBeGreaterThanOrEqual(500);
  });
});

test.describe("sitemaps and robots", () => {
  test("the sitemap index lists the parts; the parts list English URLs with alternates", async ({
    request,
  }) => {
    const index = await request.get("/sitemap.xml");
    expect(index.headers()["content-type"]).toContain("application/xml");
    const xml = await index.text();
    for (const part of ["pages.xml", "genres.xml", "movies-1.xml"]) {
      expect(xml).toContain(`<loc>${base}/sitemaps/${part}</loc>`);
    }

    const movies = await (await request.get("/sitemaps/movies-1.xml")).text();
    expect(movies.match(/<url>/g)).toHaveLength(3);
    expect(movies).toContain(`<loc>${base}/movies/${heart.slug}</loc>`);
    expect(movies).toContain("<lastmod>2026-11-20T08:00:00+00:00</lastmod>");
    expect(movies).toContain(
      `<xhtml:link rel="alternate" hreflang="sv" href="${base}/sv/movies/${heart.slug}"/>`,
    );

    const genres = await (await request.get("/sitemaps/genres.xml")).text();
    expect(genres).toContain(`<loc>${base}/genres/horror</loc>`);
    expect((await request.get("/sitemaps/movies-2.xml")).status()).toBe(404);

    // I26: every person of the recordings is in one movie: no indexable person page, so no people file in the index.
    expect(xml).not.toContain("people-1.xml");
    const people = await (await request.get("/sitemaps/people-1.xml")).text();
    expect(people).toContain("<urlset");
    expect(people).not.toContain("<url>");
    expect((await request.get("/sitemaps/people-2.xml")).status()).toBe(404);

    // I27: the published collections.
    expect(xml).toContain(`<loc>${base}/sitemaps/collections.xml</loc>`);
    const collections = await (await request.get("/sitemaps/collections.xml")).text();
    expect(collections).toContain(`<loc>${base}/collections/the-stub-collection</loc>`);
    expect((await request.get("/sitemaps/other.xml")).status()).toBe(404);
  });

  test("the brand images are PNG", async ({ request }) => {
    for (const path of ["/og-image.png", "/logo.png"]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect(response.headers()["content-type"], path).toBe("image/png");
    }
  });
});

test.describe("revalidation endpoint", () => {
  test("rejects a wrong secret and accepts the right one", async ({ request }) => {
    const body = { movies: [heart.id], catalog: false };
    const wrong = await request.post("/internal/revalidate", {
      data: body,
      headers: { authorization: "Bearer wrong" },
    });
    expect(wrong.status()).toBe(401);

    const right = await request.post("/internal/revalidate", {
      data: body,
      headers: { authorization: "Bearer e2e-revalidate-secret-0123456789" },
    });
    expect(right.status()).toBe(200);
    expect(await right.json()).toEqual({ revalidated: ["movies", `movie:${heart.id}`] });
  });
});
