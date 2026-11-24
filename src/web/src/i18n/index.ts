import type { i18n as I18n } from "i18next";
import { createI18nFrom } from "./instance";
import type { SupportedLanguage } from "./languages";
import en from "./locales/en.json";
import ru from "./locales/ru.json";
import sv from "./locales/sv.json";

/** The texts of one language (the shape of `locales/en.json`). */
export type Messages = typeof en;

/**
 * All texts, bundled. Imported by server code (layouts, metadata) and tests only: client components get the texts of
 * the page's language through `AppProviders` (see `createI18nFrom`).
 */
export const resources = {
  en: { translation: en },
  ru: { translation: ru },
  sv: { translation: sv },
} as const;

export function messagesOf(locale: SupportedLanguage): Messages {
  return resources[locale].translation;
}

/** A new i18next instance for one locale, from the bundled texts (server code and tests). */
export function createI18n(locale: SupportedLanguage): I18n {
  return createI18nFrom(locale, messagesOf(locale));
}
