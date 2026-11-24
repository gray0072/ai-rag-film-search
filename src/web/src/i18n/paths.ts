import { defaultLanguage, isSupportedLanguage, type SupportedLanguage } from "./languages";

/**
 * URLs per language (spec 11 §3): English at the root (`/movies/…`), the others with a prefix (`/ru/movies/…`).
 * Components work with paths without a prefix ("app paths"); links and navigation add it.
 */
export function localizePath(path: string, locale: SupportedLanguage): string {
  if (locale === defaultLanguage || !path.startsWith("/") || path.startsWith("//")) {
    return path;
  }
  // "/" → "/ru", "/?page=2" → "/ru?page=2", "/cart" → "/ru/cart".
  return path === "/" || path.startsWith("/?") || path.startsWith("/#")
    ? `/${locale}${path.slice(1)}`
    : `/${locale}${path}`;
}

/**
 * The locale of a pathname and the pathname without its prefix: `/ru/cart` → `ru`, `/cart`. The `/en` prefix is
 * stripped too: the browser shows `/cart`, but a prerendered page saw its internal path `/en/cart` (the proxy rewrites
 * English URLs to the `en` segment), and both must give the same app path, or hydration would not match.
 */
export function splitLocale(pathname: string): { locale: SupportedLanguage; path: string } {
  const segment = pathname.split("/")[1];
  if (isSupportedLanguage(segment)) {
    const rest = pathname.slice(segment.length + 1);
    return { locale: segment, path: rest === "" ? "/" : rest };
  }
  return { locale: defaultLanguage, path: pathname };
}
