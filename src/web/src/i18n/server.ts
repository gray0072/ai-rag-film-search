import "server-only";
import { createI18n } from "./index";
import type { SupportedLanguage } from "./languages";

/** Texts for server code outside the React tree (metadata): an instance per call, never a shared one. */
export function serverTranslation(locale: SupportedLanguage) {
  return createI18n(locale).t;
}
