// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

function request(path: string, cookie?: string) {
  return new NextRequest(new URL(path, "https://filmsearch.example"), {
    headers: cookie ? { cookie } : {},
  });
}

/** The internal URL of a rewrite (Next.js passes it on in a header). */
function rewrittenTo(response: Response) {
  const target = response.headers.get("x-middleware-rewrite");
  return target ? new URL(target).pathname + new URL(target).search : undefined;
}

describe("proxy (spec 11 §3)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("serves URLs without a prefix from the en segment", async () => {
    expect(rewrittenTo(await proxy(request("/")))).toBe("/en");
    expect(rewrittenTo(await proxy(request("/movies/42?x=1")))).toBe("/en/movies/42?x=1");
  });

  it("redirects /en URLs permanently to the URL without the prefix", async () => {
    const response = await proxy(request("/en/movies/42?page=2"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://filmsearch.example/movies/42?page=2");
    expect((await proxy(request("/en"))).headers.get("location")).toBe(
      "https://filmsearch.example/",
    );
  });

  it("passes Russian and Swedish URLs through", async () => {
    const response = await proxy(request("/ru/movies/42"));
    expect(response.status).toBe(200);
    expect(rewrittenTo(response)).toBeUndefined();
    expect(response.headers.get("location")).toBeNull();
  });

  it("sends an unknown prefix to a route that does not exist (404)", async () => {
    expect(rewrittenTo(await proxy(request("/de/movies/42")))).toBe("/en/de/movies/42");
  });

  it("redirects / and the payment return pages by the language cookie only", async () => {
    const home = await proxy(request("/", "filmsearch-locale=sv"));
    expect(home.status).toBe(307);
    expect(home.headers.get("location")).toBe("https://filmsearch.example/sv");

    const success = await proxy(request("/checkout/success?orderId=1", "filmsearch-locale=ru"));
    expect(success.headers.get("location")).toBe(
      "https://filmsearch.example/ru/checkout/success?orderId=1",
    );

    // Other pages keep their URL's language; English and unknown cookie values change nothing.
    expect(rewrittenTo(await proxy(request("/movies/42", "filmsearch-locale=ru")))).toBe(
      "/en/movies/42",
    );
    expect(rewrittenTo(await proxy(request("/", "filmsearch-locale=en")))).toBe("/en");
    expect(rewrittenTo(await proxy(request("/", "filmsearch-locale=xx")))).toBe("/en");
  });

  it("never redirects by the browser language", async () => {
    const response = await proxy(
      new NextRequest("https://filmsearch.example/", { headers: { "accept-language": "ru-RU" } }),
    );
    expect(rewrittenTo(response)).toBe("/en");
  });

  it("leaves robots.txt, the sitemaps and the internal routes at the root", async () => {
    for (const path of [
      "/robots.txt",
      "/sitemap.xml",
      "/sitemaps/movies-1.xml",
      "/internal/revalidate",
      "/logo.png",
    ]) {
      expect(rewrittenTo(await proxy(request(path))), path).toBeUndefined();
    }
  });

  it("redirects movie URLs with an id to the slug URL in the same language (I24)", async () => {
    const id = "01a1eaf7-47dc-7022-b15b-d662d0575590";
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url.endsWith(id)
            ? Response.json({ id, slug: "heart-of-the-beast-2026" })
            : new Response(null, { status: 404 }),
        ),
      ),
    );

    const swedish = await proxy(request(`/sv/movies/${id}?from=chat`));
    expect(swedish.status).toBe(308);
    expect(swedish.headers.get("location")).toBe(
      "https://filmsearch.example/sv/movies/heart-of-the-beast-2026",
    );
    expect((await proxy(request(`/movies/${id}`))).headers.get("location")).toBe(
      "https://filmsearch.example/movies/heart-of-the-beast-2026",
    );

    // An unknown id goes on to the page, which answers 404.
    const unknown = await proxy(request("/movies/0190a000-0000-7000-8000-00000000dead"));
    expect(rewrittenTo(unknown)).toBe("/en/movies/0190a000-0000-7000-8000-00000000dead");
    vi.unstubAllGlobals();
  });

  it("marks every response noindex unless indexing is allowed (spec 11 §8)", async () => {
    expect((await proxy(request("/"))).headers.get("x-robots-tag")).toBe("noindex");
    expect((await proxy(request("/en/cart"))).headers.get("x-robots-tag")).toBe("noindex");

    vi.stubEnv("SEO_ALLOW_INDEXING", "true");
    expect((await proxy(request("/"))).headers.get("x-robots-tag")).toBeNull();
  });
});
