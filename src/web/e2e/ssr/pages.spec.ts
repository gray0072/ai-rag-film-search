import { expect, test, type APIResponse } from "@playwright/test";

// Server rendering (I23, spec 11 §2–4, §8) against the stub API (e2e/stub-api): what a crawler gets without
// JavaScript, URLs per language, status codes and the indexing guard.

const heart = "heart-of-the-beast-2026";
const unknownId = "0190a000-0000-7000-8000-00000000dead";

async function html(response: APIResponse) {
  expect(response.headers()["content-type"]).toContain("text/html");
  return response.text();
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the catalog has its movies and prices in the HTML", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Catalog", level: 1 })).toBeVisible();
    const cards = page.getByRole("list", { name: "Movies" }).getByRole("article");
    await expect(cards).toHaveCount(3);
    await expect(cards.first().getByRole("link")).toHaveAttribute("href", `/movies/${heart}`);
    await expect(cards.first().getByText(/^from \$/)).toBeVisible();
  });

  test("the movie page has the title, the overview and the prices in the HTML", async ({
    page,
  }) => {
    await page.goto(`/movies/${heart}`);
    await expect(page.getByRole("heading", { name: "Heart of the Beast", level: 1 })).toBeVisible();
    await expect(page.getByText(/^After a harrowing plane crash/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Buy for $14.99" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Rent for 48 h, \$4\.99/ })).toBeVisible();
  });

  test("the Russian movie page is Russian", async ({ page }) => {
    await page.goto(`/ru/movies/${heart}`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(page.getByRole("heading", { name: "Сердце зверя", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Купить за 14,99/ })).toBeVisible();
    // Links stay in the page's language.
    await expect(
      page
        .getByRole("navigation", { name: "Основная навигация" })
        .getByRole("link", { name: "Каталог" }),
    ).toHaveAttribute("href", "/ru");
  });

  test("the Swedish catalog is Swedish", async ({ page }) => {
    await page.goto("/sv");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.getByRole("heading", { name: "Katalog", level: 1 })).toBeVisible();
  });
});

test.describe("status codes and URLs", () => {
  test("an unknown movie, page or language prefix answers 404 with noindex", async ({
    request,
  }) => {
    for (const path of [
      `/movies/${unknownId}`,
      "/movies/not-a-guid",
      "/no-such-page",
      `/de/movies/${heart}`,
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(404);
      // The root layout is below the [locale] segment, so Next.js sends a minimal document and the browser draws the
      // not-found page from the payload (see the next test). Crawlers go by the status code.
      expect(await html(response), path).toContain('<meta name="robots" content="noindex"/>');
    }
  });

  test("the not-found page shows with the layout in the visitor's language", async ({ page }) => {
    const response = await page.goto(`/ru/movies/${unknownId}`);
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: "Страница не найдена", level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Вернуться в каталог" })).toHaveAttribute(
      "href",
      "/ru",
    );
  });

  test("/en URLs and trailing slashes redirect permanently to the one URL of the page", async ({
    request,
  }) => {
    const prefixed = await request.get(`/en/movies/${heart}?page=2`, { maxRedirects: 0 });
    expect(prefixed.status()).toBe(308);
    expect(new URL(prefixed.headers().location ?? "", "http://x").pathname).toBe(
      `/movies/${heart}`,
    );

    const slash = await request.get(`/ru/movies/${heart}/`, { maxRedirects: 0 });
    expect(slash.status()).toBe(308);
    expect(new URL(slash.headers().location ?? "", "http://x").pathname).toBe(
      `/ru/movies/${heart}`,
    );
  });

  test("/ follows the language the visitor picked, never the browser language", async ({
    request,
  }) => {
    const picked = await request.get("/", {
      headers: { cookie: "filmsearch-locale=sv" },
      maxRedirects: 0,
    });
    expect(picked.status()).toBe(307);
    expect(new URL(picked.headers().location ?? "", "http://x").pathname).toBe("/sv");

    const browser = await request.get("/", {
      headers: { "accept-language": "ru-RU" },
      maxRedirects: 0,
    });
    expect(browser.status()).toBe(200);
    expect(await html(browser)).toContain('lang="en"');
  });

  test("public pages set no cookie", async ({ request }) => {
    for (const path of ["/", "/?page=2", `/movies/${heart}`, `/ru/movies/${heart}`, "/sv"]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect(response.headers()["set-cookie"], path).toBeUndefined();
    }
  });
});

test.describe("indexing", () => {
  test("with indexing off, robots.txt disallows everything and every page says noindex", async ({
    request,
  }) => {
    const robots = await request.get("/robots.txt");
    expect(await robots.text()).toMatch(/User-Agent: \*\s+Disallow: \//);

    for (const path of ["/", `/movies/${heart}`, "/cart", "/no-such-page", "/robots.txt"]) {
      const response = await request.get(path);
      expect(response.headers()["x-robots-tag"], path).toBe("noindex");
    }
  });

  test("search, filtered catalog pages and app pages are noindex, follow", async ({ request }) => {
    for (const path of [
      "/search?q=heat",
      "/?genres=drama,horror",
      "/?sort=year",
      "/cart",
      "/ru/login",
      "/chat",
    ]) {
      expect(await html(await request.get(path)), path).toContain(
        '<meta name="robots" content="noindex, follow"/>',
      );
    }
    // The catalog and its pages are meant to be indexed (once the deployment allows it).
    for (const path of ["/", "/?page=2", `/movies/${heart}`]) {
      expect(await html(await request.get(path)), path).not.toContain('name="robots"');
    }
  });
});

test.describe("with JavaScript", () => {
  test("the server-rendered catalog hydrates and opens a movie by client navigation", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto("/ru");
    const link = page.getByRole("article").first().getByRole("link");
    await link.click();

    await expect(page).toHaveURL(new RegExp(`/ru/movies/${heart}$`));
    await expect(page.getByRole("heading", { name: "Сердце зверя", level: 1 })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
