import { NextResponse, type NextRequest } from "next/server";
import { defaultLanguage, isSupportedLanguage, languageCookie } from "@/i18n/languages";
import { localizePath } from "@/i18n/paths";
import { allowIndexing } from "@/server/config";

/** Pages that follow the language cookie when they are opened without a prefix (spec 11 §3, ADR-0014). */
function followsLanguageCookie(pathname: string): boolean {
  // `/`: the visitor picked a language before. The payment return pages: the API sends the browser back to
  // `/checkout/success` and `/checkout/cancel` without a prefix (Stripe, the fake payment page).
  return pathname === "/" || pathname === "/checkout/success" || pathname === "/checkout/cancel";
}

/** Files at the root that are routes of their own, not pages of a locale. */
const rootFiles = new Set(["/robots.txt"]);

/**
 * Locale routing (spec 11 §3): English at the root, `/ru` and `/sv` prefixes.
 * - `/en/…` → 308 to the same path without the prefix (one URL per page and language).
 * - `/ru/…`, `/sv/…` → the page of that locale.
 * - anything else → rewritten to the `en` segment (`/cart` is served by `app/[locale]/cart` with `locale = en`); an
 *   unknown prefix (`/de/…`) becomes `/en/de/…`, which no route matches: 404.
 * There is no redirect by the browser's language: a crawler sends none and would see one language only.
 * Trailing slashes are removed by Next.js itself (308) before this runs.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const prefix = pathname.split("/")[1];
  let response: NextResponse;

  if (rootFiles.has(pathname)) {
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

  // Spec 11 §8: a deployment that may not be indexed says so on every page, also on redirects and errors.
  if (!allowIndexing()) {
    response.headers.set("X-Robots-Tag", "noindex");
  }
  return response;
}

export const config = {
  // Everything except the API and the fake payment page (proxied to the API: Caddy in the deployment, rewrites in
  // development), the health endpoints, Next.js assets and the files of `public/`.
  matcher: ["/((?!api/|fake-checkout|health$|alive$|_next/|favicon\\.svg$).*)"],
};
