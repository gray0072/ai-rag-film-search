import type { MovieDetails, MovieSummary, OfferItem, PersonDetails } from "@/api/types";
import type { SupportedLanguage } from "@/i18n/languages";
import { posterUrl } from "@/lib/tmdb";
import { absoluteUrl, moviePath, personPath } from "./urls";

/**
 * Structured data (JSON-LD) of the public pages (spec 11 §6, FR-SEO-5). Every value comes from the API response:
 * prices are the database's, never text. No `aggregateRating`: the ratings are TMDB's, not reviews collected by the
 * store, and marking them up as the store's own breaks the search engines' review snippet rules.
 */
export type JsonLd = Record<string, unknown>;

const context = "https://schema.org";

/**
 * The text of a `<script type="application/ld+json">`. Movie data is untrusted (AGENTS.md): `<` is written as `<`,
 * so a `</script>` in an overview cannot end the tag; the JSON stays the same for a parser.
 */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Several objects of one page in one script: `{ "@context", "@graph": [...] }`. */
export function graph(...items: JsonLd[]): JsonLd {
  return { "@context": context, "@graph": items };
}

/** A price in major units as schema.org wants it (`14.99`), from minor units and the currency's digits. */
export function majorUnits(priceMinor: number, currency: string): string {
  const digits =
    new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  return (priceMinor / 10 ** digits).toFixed(digits);
}

/** ISO 8601 duration of a runtime: 136 → `PT2H16M`. */
export function isoDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const h = hours > 0 ? `${String(hours)}H` : "";
  const m = rest > 0 || hours === 0 ? `${String(rest)}M` : "";
  return `PT${h}${m}`;
}

/** Localized names of the offers ("Buy", "Rent for 48 hours"). */
export interface OfferNames {
  buy: string;
  rent: (hours: number) => string;
}

/** `Movie` with one `Offer` per active offer (spec 11 §6). */
export function movieJsonLd(
  movie: MovieDetails,
  locale: SupportedLanguage,
  offerNames: OfferNames,
): JsonLd {
  const url = absoluteUrl(moviePath(movie.slug), locale);
  // Each person links to their page (I26), the same URL as the person page's own `Person`.
  const person = (p: { name: string; slug: string }) => ({
    "@type": "Person",
    name: p.name,
    url: absoluteUrl(personPath(p.slug), locale),
  });
  return compact({
    "@type": "Movie",
    "@id": `${url}#movie`,
    name: movie.title,
    alternateName:
      movie.originalTitle && movie.originalTitle !== movie.title ? movie.originalTitle : undefined,
    url,
    image: posterUrl(movie.posterPath, "w780"),
    description: movie.overview ?? undefined,
    datePublished: movie.releaseDate ?? (movie.year === null ? undefined : String(movie.year)),
    duration: movie.runtimeMinutes ? isoDuration(movie.runtimeMinutes) : undefined,
    genre: movie.genres.length > 0 ? movie.genres.map((genre) => genre.name) : undefined,
    inLanguage: movie.originalLanguage || undefined,
    director: movie.directors.length > 0 ? movie.directors.map(person) : undefined,
    actor: movie.cast.length > 0 ? movie.cast.slice(0, 5).map(person) : undefined,
    offers:
      movie.offers.length > 0
        ? movie.offers.map((offer) => offerJsonLd(offer, url, offerNames))
        : undefined,
  });
}

function offerJsonLd(offer: OfferItem, url: string, names: OfferNames): JsonLd {
  return {
    "@type": "Offer",
    name: offer.type === "buy" ? names.buy : names.rent(offer.rentalHours ?? 48),
    price: majorUnits(offer.priceMinor, offer.currency),
    priceCurrency: offer.currency,
    availability: "https://schema.org/InStock",
    url,
  };
}

export interface Crumb {
  name: string;
  url: string;
}

export function breadcrumbJsonLd(crumbs: readonly Crumb[]): JsonLd {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: crumb.url,
    })),
  };
}

/** The catalog: `WebSite` and `Organization` (name, logo, URL). */
export function siteJsonLd(options: {
  locale: SupportedLanguage;
  name: string;
  description: string;
  logoUrl: string;
}): JsonLd[] {
  const { locale, name, description, logoUrl } = options;
  const url = absoluteUrl("/", locale);
  return [
    { "@type": "WebSite", "@id": `${url}#website`, name, url, description, inLanguage: locale },
    {
      "@type": "Organization",
      "@id": `${absoluteUrl("/", "en")}#organization`,
      name,
      url: absoluteUrl("/", "en"),
      logo: logoUrl,
    },
  ];
}

/** A genre page: `CollectionPage` with an `ItemList` of the movies on the page. */
export function genreJsonLd(options: {
  name: string;
  description: string;
  url: string;
  locale: SupportedLanguage;
  movies: readonly MovieSummary[];
  firstPosition: number;
}): JsonLd {
  const { name, description, url, locale, movies, firstPosition } = options;
  return {
    "@type": "CollectionPage",
    "@id": `${url}#page`,
    name,
    description,
    url,
    inLanguage: locale,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: movies.map((movie, index) => ({
        "@type": "ListItem",
        position: firstPosition + index,
        url: absoluteUrl(moviePath(movie.slug), locale),
        name: movie.title,
      })),
    },
  };
}

/** A collection page (I27, spec 11 §6): `CollectionPage` with an `ItemList` of all its movies, like a genre page. */
export function collectionJsonLd(options: {
  name: string;
  description: string;
  url: string;
  locale: SupportedLanguage;
  movies: readonly MovieSummary[];
}): JsonLd {
  return genreJsonLd({ ...options, firstPosition: 1 });
}

/**
 * A person page (I26, spec 11 §6): `ProfilePage` whose `mainEntity` is the `Person` (with the TMDB profile as `sameAs`),
 * and an `ItemList` of the person's movies on the page.
 */
export function personJsonLd(options: {
  person: PersonDetails;
  name: string;
  description: string;
  locale: SupportedLanguage;
  movies: readonly MovieSummary[];
}): JsonLd {
  const { person, name, description, locale, movies } = options;
  const url = absoluteUrl(personPath(person.slug), locale);
  return {
    "@type": "ProfilePage",
    "@id": `${url}#page`,
    name,
    description,
    url,
    inLanguage: locale,
    mainEntity: compact({
      "@type": "Person",
      "@id": `${url}#person`,
      name: person.name,
      url,
      sameAs:
        person.tmdbId === null
          ? undefined
          : `https://www.themoviedb.org/person/${String(person.tmdbId)}`,
    }),
    hasPart: {
      "@type": "ItemList",
      itemListElement: movies.map((movie, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(moviePath(movie.slug), locale),
        name: movie.title,
      })),
    },
  };
}

/** Drops undefined values, so the JSON has no empty properties. */
function compact(value: Record<string, unknown>): JsonLd {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined));
}
