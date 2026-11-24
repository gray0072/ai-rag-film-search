export const supportedLanguages = ["en", "ru", "sv"] as const;

export type SupportedLanguage = (typeof supportedLanguages)[number];

export const defaultLanguage: SupportedLanguage = "en";

/**
 * Cookie with the language the visitor picked in the switcher (spec 11 §3). Only `/` and the payment return pages
 * redirect by it; every other URL carries its language in the path.
 */
export const languageCookie = "filmsearch-locale";

/**
 * Language names in the language itself (endonyms). They are the same in every UI locale on purpose,
 * so they are not translated through the resource files.
 */
export const languageNames: Record<SupportedLanguage, string> = {
  en: "English",
  ru: "Русский",
  sv: "Svenska",
};

export function isSupportedLanguage(value: string | undefined): value is SupportedLanguage {
  return supportedLanguages.some((language) => language === value);
}

/** Normalizes a language tag (`ru-RU`, `sv`) to a supported language, falling back to English. */
export function toSupportedLanguage(value: string | undefined): SupportedLanguage {
  const base = value?.split("-")[0]?.toLowerCase();
  return isSupportedLanguage(base) ? base : defaultLanguage;
}
