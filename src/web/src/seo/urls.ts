import { defaultLanguage, supportedLanguages, type SupportedLanguage } from "@/i18n/languages";
import { localizePath } from "@/i18n/paths";
import { publicBaseUrl } from "@/server/config";

/**
 * Absolute URLs of indexable pages (spec 11 §3, §5): the public origin (`SEO_PUBLIC_BASE_URL`) and the app path with
 * the locale prefix (none for English). Canonicals carry no query parameters except `page` > 1.
 */
export function absoluteUrl(path: string, locale: SupportedLanguage): string {
  return `${publicBaseUrl()}${localizePath(path, locale)}`;
}

/** `hreflang` alternates of a page: every locale and `x-default` (= English). */
export function languageAlternates(path: string): Record<SupportedLanguage | "x-default", string> {
  const alternates = Object.fromEntries(
    supportedLanguages.map((locale) => [locale, absoluteUrl(path, locale)]),
  ) as Record<SupportedLanguage, string>;
  return { ...alternates, "x-default": absoluteUrl(path, defaultLanguage) };
}

/** The app path of a page of a paged list: `?page=N` only from page 2 on. */
export function withPage(path: string, page: number): string {
  return page > 1 ? `${path}?page=${String(page)}` : path;
}

export { collectionPath, genrePath, moviePath, personPath } from "@/lib/paths";
