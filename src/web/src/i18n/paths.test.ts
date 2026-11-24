import { describe, expect, it } from "vitest";
import { localizePath, splitLocale } from "./paths";

describe("localizePath", () => {
  it("keeps English at the root and prefixes the other locales", () => {
    expect(localizePath("/movies/1", "en")).toBe("/movies/1");
    expect(localizePath("/movies/1", "ru")).toBe("/ru/movies/1");
    expect(localizePath("/", "sv")).toBe("/sv");
    expect(localizePath("/?page=2", "ru")).toBe("/ru?page=2");
    expect(localizePath("/search?q=heat", "sv")).toBe("/sv/search?q=heat");
  });

  it("leaves other URLs alone", () => {
    expect(localizePath("https://checkout.stripe.com/x", "ru")).toBe(
      "https://checkout.stripe.com/x",
    );
    expect(localizePath("//evil.example", "ru")).toBe("//evil.example");
  });
});

describe("splitLocale", () => {
  it("reads the locale prefix and strips it", () => {
    expect(splitLocale("/ru/cart")).toEqual({ locale: "ru", path: "/cart" });
    expect(splitLocale("/sv")).toEqual({ locale: "sv", path: "/" });
    expect(splitLocale("/cart")).toEqual({ locale: "en", path: "/cart" });
    expect(splitLocale("/")).toEqual({ locale: "en", path: "/" });
  });

  it("strips the internal en segment of a prerendered page", () => {
    expect(splitLocale("/en/cart")).toEqual({ locale: "en", path: "/cart" });
  });

  it("does not take a word that starts like a locale for a prefix", () => {
    expect(splitLocale("/russia")).toEqual({ locale: "en", path: "/russia" });
  });
});
