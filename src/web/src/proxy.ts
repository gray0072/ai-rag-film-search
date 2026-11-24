import { NextResponse, type NextRequest } from "next/server";
import { defaultLanguage, isSupportedLanguage, languageCookie } from "@/i18n/languages";
import { localizePath } from "@/i18n/paths";
import { allowIndexing, apiInternalUrl } from "@/server/config";

/** Pages that follow the language cookie when they are opened without a prefix (spec 11 §3, ADR-0014). */
function followsLanguageCookie(pathname: string): boolean {
  // `/`: the visitor picked a language before. The payment return pages: the API sends the browser back to
  // `/checkout/success` and `/checkout/cancel` without a prefix (Stripe, the fake payment page).
  return pathname === "/" || pathname === "/checkout/success" || pathname === "/checkout/cancel";
}

/** Files at the root that are routes of their own, not pages of a locale (spec 11 §7; I24). */
const rootFiles = new Set(["/robots.txt", "/sitemap.xml", "/og-image.png", "/logo.png"]);

/** Route folders at the root: the sitemap parts and the revalidation endpoint of the API and the Worker. */
const rootFolders = ["/sitemaps/", "/internal/"];

function isRootRoute(pathname: string): boolean {
  return rootFiles.has(pathname) || rootFolders.some((folder) => pathname.startsWith(folder));
}

/**
 * Locale routing (spec 11 §3): English at the root, `/ru` and `/sv` prefixes.
 * - `/en/…` → 308 to the same path without the prefix (one URL per page and language).
 * - `/ru/…`, `/sv/…` → the page of that locale.
 * - anything else → rewritten to the `en` segment (`/cart` is served by `app/[locale]/cart` with `locale = en`); an
 *   unknown prefix (`/de/…`) becomes `/en/de/…`, which no route matches: 404.
 * There is no redirect by the browser's language: a crawler sends none and would see one language only.
 * Trailing slashes are removed by Next.js itself (308) before this runs.
 * Movie URLs with an id (before I24) answer 308 to the slug URL (`legacyMovieRedirect`).
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const response = (await legacyMovieRedirect(request)) ?? routeLocale(request);

  // Spec 11 §8: a deployment that may not be indexed says so on every page, also on redirects and errors.
  if (!allowIndexing()) {
    response.headers.set("X-Robots-Tag", "noindex");
  }
  return response;
}

/** A movie URL with an id: `/movies/{id}`, `/ru/movies/{id}`, `/sv/movies/{id}`. */
const movieIdPath =
  /^(?:\/(ru|sv))?\/movies\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/**
 * FR-SEO-3: the movie URLs before slugs (links in chat histories, bookmarks) answer 308 to the slug URL in the same
 * language. Here and not in the page: Next.js 16.4 sends the `Location` header twice when a cached (ISR) page redirects
 * on a cache miss. An unknown id, or an API that does not answer, goes on to the page (404 or the error page).
 */
async function legacyMovieRedirect(request: NextRequest): Promise<NextResponse | undefined> {
  const match = movieIdPath.exec(request.nextUrl.pathname);
  if (!match) {
    return undefined;
  }
  try {
    const response = await fetch(`${apiInternalUrl()}/api/movies/${match[2] ?? ""}`, {
      headers: { "Accept-Language": defaultLanguage },
      signal: AbortSignal.timeout(5000),
    });
    const movie = response.ok ? ((await response.json()) as { slug?: unknown }) : undefined;
    if (typeof movie?.slug !== "string") {
      return undefined;
    }
    const locale = match[1] === "ru" || match[1] === "sv" ? match[1] : defaultLanguage;
    const url = request.nextUrl.clone();
    url.pathname = localizePath(`/movies/${movie.slug}`, locale);
    url.search = "";
    return NextResponse.redirect(url, 308);
  } catch {
    return undefined;
  }
}

/** The locale routing of a request (see `proxy`). */
export function routeLocale(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const prefix = pathname.split("/")[1];
  let response: NextResponse;

  if (isRootRoute(pathname)) {
    response = NextResponse.next();
  } else if (prefix === defaultLanguage) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(defaultLanguage.length + 1) || "/";
    response = NextResponse.redirect(url, 308);
  } else if (isSupportedLanguage(prefix)) {
    response = NextResponse.next();
  } else {
    const chosen = request.cookies.get(languageCookie)?.value;
    if (
      followsLanguageCookie(pathname) &&
      isSupportedLanguage(chosen) &&
      chosen !== defaultLanguage
    ) {
      const url = request.nextUrl.clone();
      url.pathname = localizePath(pathname, chosen);
      // 307: the target depends on the cookie, so the redirect must not be cached as permanent.
      response = NextResponse.redirect(url, 307);
    } else {
      const url = request.nextUrl.clone();
      url.pathname = `/${defaultLanguage}${pathname === "/" ? "" : pathname}`;
      response = NextResponse.rewrite(url);
    }
  }
  return response;
}

export const config = {
  // Everything except the API and the fake payment page (proxied to the API: Caddy in the deployment, rewrites in
  // development), the health endpoints, Next.js assets and the files of `public/`.
  matcher: ["/((?!api/|fake-checkout|health$|alive$|_next/|favicon\\.svg$).*)"],
};
