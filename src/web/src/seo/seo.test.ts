// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionDetails, MovieDetails, PersonDetails } from "@/api/types";
import { introParagraphs, plainIntro } from "@/features/collections/intro";
import { serverTranslation } from "@/i18n/server";
import { aMovie } from "@/test/mockApi";
import {
  breadcrumbJsonLd,
  collectionJsonLd,
  genreJsonLd,
  graph,
  isoDuration,
  majorUnits,
  movieJsonLd,
  personJsonLd,
  serializeJsonLd,
} from "./jsonLd";
import {
  catalogMetadata,
  collectionMetadata,
  genreMetadata,
  movieMetadata,
  movieName,
  personMetadata,
  personMovies,
  personName,
} from "./metadata";
import { urlsetXml, sitemapIndexXml } from "./sitemap";
import { cutAtWord, describe as describeText, fitTitle } from "./text";
import { absoluteUrl, languageAlternates } from "./urls";

const base = "https://demo.filmsearch.test";

function details(overrides: Partial<MovieDetails> = {}): MovieDetails {
  return {
    ...aMovie(),
    tmdbId: 603,
    imdbId: "tt0133093",
    originalLanguage: "en",
    releaseDate: "1999-03-31",
    tagline: null,
    backdropPath: null,
    keywords: [],
    directors: [{ id: "d1", slug: "lana-wachowski", name: "Lana Wachowski" }],
    writers: [],
    cast: Array.from({ length: 7 }, (_, index) => ({
      id: `c${String(index)}`,
      slug: `actor-${String(index + 1)}`,
      name: `Actor ${String(index + 1)}`,
      character: null,
    })),
    ...overrides,
  };
}

function person(overrides: Partial<PersonDetails> = {}): PersonDetails {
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

const offerNames = { buy: "Buy", rent: (hours: number) => `Rent for ${String(hours)} hours` };

beforeEach(() => {
  vi.stubEnv("SEO_PUBLIC_BASE_URL", `${base}/`);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("URLs and alternates (spec 11 §3, FR-SEO-2)", () => {
  it("puts English at the root and the other locales under a prefix, with x-default", () => {
    expect(absoluteUrl("/movies/the-matrix-1999", "en")).toBe(`${base}/movies/the-matrix-1999`);
    expect(absoluteUrl("/", "ru")).toBe(`${base}/ru`);
    expect(languageAlternates("/genres/drama?page=2")).toEqual({
      en: `${base}/genres/drama?page=2`,
      ru: `${base}/ru/genres/drama?page=2`,
      sv: `${base}/sv/genres/drama?page=2`,
      "x-default": `${base}/genres/drama?page=2`,
    });
  });
});

describe("titles and descriptions (spec 11 §5)", () => {
  it("falls back to shorter templates and cuts at a word", () => {
    expect(
      fitTitle([
        "A very long title that does not fit into sixty-five characters at all, no",
        "Short",
      ]),
    ).toBe("Short");
    const cut = fitTitle(["x".repeat(70), "word ".repeat(20)]);
    expect(cut.length).toBeLessThanOrEqual(65);
    expect(cut.endsWith("…")).toBe(true);
    expect(cutAtWord("one two three", 9)).toBe("one two…");
  });

  it("makes a description of 50 to 155 characters", () => {
    expect(describeText("Short.", "Buy or rent it online at FilmSearch.")).toBe(
      "Short. Buy or rent it online at FilmSearch.",
    );
    const long = describeText("word ".repeat(60), "tail");
    expect(long.length).toBeLessThanOrEqual(155);
    expect(describeText(null, "Buy or rent The Matrix (1999) online at FilmSearch.")).toBe(
      "Buy or rent The Matrix (1999) online at FilmSearch.",
    );
  });
});

describe("metadata (FR-SEO-4)", () => {
  it("gives a movie page its title, canonical, alternates, Open Graph and Twitter card", () => {
    const metadata = movieMetadata(serverTranslation("ru"), "ru", details());

    expect(metadata.title).toEqual({
      absolute: "The Matrix (1999) — купить или взять напрокат | FilmSearch",
    });
    expect(metadata.description).toBe(
      "A hacker learns the truth about reality. Купите или возьмите напрокат онлайн в FilmSearch.",
    );
    expect(metadata.alternates?.canonical).toBe(`${base}/ru/movies/the-matrix-1999`);
    expect(metadata.alternates?.languages).toMatchObject({
      "x-default": `${base}/movies/the-matrix-1999`,
    });
    expect(metadata.openGraph).toMatchObject({
      type: "video.movie",
      locale: "ru_RU",
      alternateLocale: ["en_US", "sv_SE"],
      images: [{ url: "https://image.tmdb.org/t/p/w780/matrix.jpg", width: 780, height: 1170 }],
    });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("tells movies with the same title and year apart by the director", () => {
    const t = serverTranslation("en");
    const second = details({
      title: "The Odyssey",
      year: 2026,
      slug: "the-odyssey-2026-2",
      directors: [{ id: "d", slug: "marcel-walz", name: "Marcel Walz" }],
    });
    expect(movieMetadata(t, "en", second).title).toEqual({
      absolute: "The Odyssey (2026, Marcel Walz) — buy or rent online | FilmSearch",
    });
    expect(movieMetadata(t, "en", { ...second, slug: "the-odyssey-2026" }).title).toEqual({
      absolute: "The Odyssey (2026) — buy or rent online | FilmSearch",
    });
    // A number in the title is not a collision suffix.
    expect(movieName({ ...second, year: 2017, slug: "blade-runner-2049-2017" })).toBe(
      "The Odyssey (2017)",
    );
    expect(movieName({ ...second, year: null, slug: "solaris-2" })).toBe("The Odyssey");
  });

  it("keeps a long movie title within 65 characters", () => {
    const metadata = movieMetadata(
      serverTranslation("en"),
      "en",
      details({
        title: "KONOSUBA – God's blessing on this wonderful world! Legend of Crimson",
        year: 2019,
      }),
    );
    const title = (metadata.title as { absolute: string }).absolute;
    expect(title.length).toBeLessThanOrEqual(65);
    expect(title.startsWith("KONOSUBA")).toBe(true);
  });

  it("gives the catalog and genre pages a canonical with the page from 2 on", () => {
    const t = serverTranslation("en");
    expect(catalogMetadata(t, "en", 1).alternates?.canonical).toBe(`${base}/`);
    const second = catalogMetadata(serverTranslation("sv"), "sv", 2);
    expect(second.alternates?.canonical).toBe(`${base}/sv?page=2`);
    expect(second.title).toEqual({
      absolute: "Filmer att köpa eller hyra online, sida 2 | FilmSearch",
    });

    const genre = genreMetadata(t, "en", { id: 18, slug: "drama", name: "Drama" }, 3, "/p.jpg");
    expect(genre.title).toEqual({
      absolute: "Drama movies, page 3 — buy or rent online | FilmSearch",
    });
    expect(genre.alternates?.canonical).toBe(`${base}/genres/drama?page=3`);
    expect((genre.description ?? "").length).toBeLessThanOrEqual(155);
    expect(genre.description).toMatch(/^Dramas are movies about people/);
  });
});

describe("person pages (I26, FR-SEO-12)", () => {
  it("names the person's movies in the description and indexes from two movies", () => {
    const t = serverTranslation("en");
    const metadata = personMetadata(t, "en", person());

    expect(metadata.title).toEqual({
      absolute: "Lana Wachowski movies — buy or rent online | FilmSearch",
    });
    expect(metadata.description).toBe(
      "Lana Wachowski in the FilmSearch catalog: Speed Racer (2008), The Matrix (1999). Buy or rent them online.",
    );
    expect(metadata.alternates?.canonical).toBe(`${base}/people/lana-wachowski`);
    expect(metadata.robots).toBeUndefined();

    const thin = personMetadata(serverTranslation("ru"), "ru", person({ movieCount: 1 }));
    expect(thin.robots).toEqual({ index: false, follow: true });

    // A second person of the same name is told apart by their newest movie.
    expect(personMetadata(t, "en", person({ slug: "lana-wachowski-2" })).title).toEqual({
      absolute: "Lana Wachowski (Speed Racer) movies | FilmSearch",
    });
    expect(personName({ name: "Player 2", slug: "player-2" }, aMovie())).toBe("Player 2");
    expect(thin.title).toEqual({
      absolute: "Lana Wachowski: фильмы — купить или взять напрокат | FilmSearch",
    });
  });
});

describe("collection pages (I27, FR-SEO-13)", () => {
  const collection: CollectionDetails = {
    id: "c1",
    slug: "worlds-that-are-not-what-they-seem",
    title: "Machine dreams",
    intro:
      "Movies that ask what is real and what is a dream.\n\nStart with **The Matrix**, then **Stalker**: two very different machines.",
    movies: [
      aMovie(),
      aMovie({ id: "m2", slug: "stalker-1979", title: "Stalker", posterPath: null }),
    ],
    updatedAt: "2026-11-27T10:00:00Z",
  };

  it("uses the title, the intro without markup and the first poster", () => {
    const metadata = collectionMetadata(serverTranslation("en"), "en", collection);

    expect(metadata.title).toEqual({
      absolute: "Machine dreams — movies to buy or rent | FilmSearch",
    });
    expect(metadata.description).toBe(
      "Movies that ask what is real and what is a dream. Start with The Matrix, then Stalker: two very different machines.",
    );
    expect(metadata.alternates?.canonical).toBe(
      `${base}/collections/worlds-that-are-not-what-they-seem`,
    );
    expect(metadata.alternates?.languages).toMatchObject({
      sv: `${base}/sv/collections/worlds-that-are-not-what-they-seem`,
    });
    expect(metadata.openGraph?.images).toEqual([
      expect.objectContaining({ url: "https://image.tmdb.org/t/p/w780/matrix.jpg" }),
    ]);
    expect(metadata.robots).toBeUndefined();

    // A long title falls back to the shorter template, then to the bare title.
    const long = collectionMetadata(serverTranslation("ru"), "ru", {
      ...collection,
      title: "Миры, которые совсем не то, чем кажутся на первый взгляд",
    });
    expect(long.title).toEqual({
      absolute: "Миры, которые совсем не то, чем кажутся на первый взгляд",
    });
  });

  it("is a CollectionPage with all its movies", () => {
    const url = `${base}/collections/worlds-that-are-not-what-they-seem`;
    const data = collectionJsonLd({
      name: collection.title,
      description: "Movies that ask what is real.",
      url,
      locale: "en",
      movies: collection.movies,
    });

    expect(data).toMatchObject({
      "@type": "CollectionPage",
      "@id": `${url}#page`,
      inLanguage: "en",
    });
    expect(data.mainEntity).toEqual({
      "@type": "ItemList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          url: `${base}/movies/the-matrix-1999`,
          name: "The Matrix",
        },
        { "@type": "ListItem", position: 2, url: `${base}/movies/stalker-1979`, name: "Stalker" },
      ],
    });
  });

  it("splits an intro into paragraphs with bold spans and never parses HTML", () => {
    expect(introParagraphs("One **A** two.\r\n\r\n  <b>x</b>  **B**\n\n\n")).toEqual([
      [
        { text: "One ", bold: false },
        { text: "A", bold: true },
        { text: " two.", bold: false },
      ],
      [
        { text: "<b>x</b> ", bold: false },
        { text: "B", bold: true },
      ],
    ]);
    expect(introParagraphs("**** and ** lone")).toEqual([
      [{ text: "**** and ** lone", bold: false }],
    ]);
    expect(plainIntro("A **B**\n\nC")).toBe("A B C");
  });
});

describe("JSON-LD (spec 11 §6, FR-SEO-5)", () => {
  it("describes a movie with one offer per active offer and prices from the API", () => {
    const data = movieJsonLd(details({ originalTitle: "Matrix" }), "en", offerNames);

    expect(data).toMatchObject({
      "@type": "Movie",
      name: "The Matrix",
      alternateName: "Matrix",
      url: `${base}/movies/the-matrix-1999`,
      datePublished: "1999-03-31",
      duration: "PT2H16M",
      genre: ["Science Fiction"],
      inLanguage: "en",
      director: [
        { "@type": "Person", name: "Lana Wachowski", url: `${base}/people/lana-wachowski` },
      ],
      offers: [
        {
          "@type": "Offer",
          name: "Buy",
          price: "9.99",
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
        },
        { "@type": "Offer", name: "Rent for 48 hours", price: "3.99", priceCurrency: "USD" },
      ],
    });
    expect(data.actor).toHaveLength(5);
    expect(data).not.toHaveProperty("aggregateRating");
  });

  it("leaves out what the movie does not have", () => {
    const data = movieJsonLd(
      details({
        offers: [],
        directors: [],
        cast: [],
        runtimeMinutes: null,
        releaseDate: null,
        posterPath: null,
      }),
      "en",
      offerNames,
    );
    expect(data).not.toHaveProperty("offers");
    expect(data).not.toHaveProperty("director");
    expect(data).not.toHaveProperty("image");
    expect(data).not.toHaveProperty("alternateName");
    expect(data.datePublished).toBe("1999");
  });

  it("escapes < so movie data cannot end the script tag", () => {
    const data = graph(
      movieJsonLd(
        details({ overview: "Bad </script><script>alert(1)</script>" }),
        "en",
        offerNames,
      ),
    );
    const text = serializeJsonLd(data);

    expect(text).not.toContain("<");
    expect(text).toContain("\\u003c/script>");
    expect(JSON.parse(text)).toEqual(data);
  });

  it("builds breadcrumbs and a collection page with list positions across pages", () => {
    expect(
      breadcrumbJsonLd([
        { name: "Catalog", url: `${base}/` },
        { name: "Drama", url: `${base}/genres/drama` },
      ]),
    ).toEqual({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Catalog", item: `${base}/` },
        { "@type": "ListItem", position: 2, name: "Drama", item: `${base}/genres/drama` },
      ],
    });
    const page = genreJsonLd({
      name: "Drama movies",
      description: "Intro.",
      url: `${base}/genres/drama?page=2`,
      locale: "en",
      movies: [aMovie()],
      firstPosition: 21,
    });
    expect(page).toMatchObject({
      "@type": "CollectionPage",
      mainEntity: {
        "@type": "ItemList",
        itemListElement: [{ position: 21, url: `${base}/movies/the-matrix-1999` }],
      },
    });
  });

  it("describes a person page with the person, the TMDB profile and each movie once", () => {
    const data = personJsonLd({
      person: person(),
      name: "Lana Wachowski movies",
      description: "Intro.",
      locale: "sv",
      movies: personMovies(person()),
    });
    expect(data).toMatchObject({
      "@type": "ProfilePage",
      url: `${base}/sv/people/lana-wachowski`,
      inLanguage: "sv",
      mainEntity: {
        "@type": "Person",
        name: "Lana Wachowski",
        url: `${base}/sv/people/lana-wachowski`,
        sameAs: "https://www.themoviedb.org/person/172069",
      },
      hasPart: {
        "@type": "ItemList",
        itemListElement: [
          { position: 1, url: `${base}/sv/movies/speed-racer-2008`, name: "Speed Racer" },
          { position: 2, url: `${base}/sv/movies/the-matrix-1999`, name: "The Matrix" },
        ],
      },
    });
    expect(
      personJsonLd({
        person: person({ tmdbId: null }),
        name: "x",
        description: "x",
        locale: "en",
        movies: [],
      }).mainEntity,
    ).not.toHaveProperty("sameAs");
  });

  it("formats prices and durations", () => {
    expect(majorUnits(1499, "USD")).toBe("14.99");
    expect(majorUnits(1500, "JPY")).toBe("1500");
    expect(isoDuration(90)).toBe("PT1H30M");
    expect(isoDuration(120)).toBe("PT2H");
    expect(isoDuration(45)).toBe("PT45M");
  });
});

describe("sitemaps (spec 11 §7, FR-SEO-8)", () => {
  it("lists the English URL with alternates for every locale and x-default", () => {
    const xml = urlsetXml([
      { path: "/movies/tom-jerry-1940", lastModified: "2026-11-24T10:00:00Z" },
    ]);

    expect(xml).toContain(`<loc>${base}/movies/tom-jerry-1940</loc>`);
    expect(xml).toContain("<lastmod>2026-11-24T10:00:00Z</lastmod>");
    for (const [lang, url] of [
      ["en", `${base}/movies/tom-jerry-1940`],
      ["ru", `${base}/ru/movies/tom-jerry-1940`],
      ["sv", `${base}/sv/movies/tom-jerry-1940`],
      ["x-default", `${base}/movies/tom-jerry-1940`],
    ]) {
      expect(xml).toContain(
        `<xhtml:link rel="alternate" hreflang="${lang ?? ""}" href="${url ?? ""}"/>`,
      );
    }
  });

  it("escapes XML and lists the parts in the index", () => {
    expect(urlsetXml([{ path: "/?a=1&b=2" }])).toContain(`<loc>${base}/?a=1&amp;b=2</loc>`);
    expect(sitemapIndexXml([{ url: `${base}/sitemaps/pages.xml` }])).toContain(
      `<sitemap>\n    <loc>${base}/sitemaps/pages.xml</loc>\n  </sitemap>`,
    );
  });
});
