import "server-only";
import { notFound } from "next/navigation";
import { isSupportedLanguage, type SupportedLanguage } from "@/i18n/languages";

/** The `[locale]` route parameter. The proxy only ever routes to `en`, `ru` and `sv`; anything else is a 404. */
export async function pageLocale(params: Promise<{ locale: string }>): Promise<SupportedLanguage> {
  const { locale } = await params;
  if (!isSupportedLanguage(locale)) {
    notFound();
  }
  return locale;
}

/** Next.js gives search parameters as a record; the filter parsers take `URLSearchParams`. */
export function toSearchParams(
  record: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(record)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) {
      params.append(key, item);
    }
  }
  return params;
}
