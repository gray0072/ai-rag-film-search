import { createInstance, type i18n as I18n } from "i18next";
import { initReactI18next } from "react-i18next";
import type { Messages } from "./index";
import { defaultLanguage, supportedLanguages, type SupportedLanguage } from "./languages";

/**
 * A new i18next instance for one locale with that locale's texts. The browser gets only the texts of the page's
 * language (the locale layout passes them down, I24): the resources of all three languages stay out of the client
 * bundle. The locale comes from the URL (`/`, `/ru`, `/sv`, spec 11 §3), so a server render of one request never sees
 * the language of another: every render tree gets its own instance instead of a global one. Initialization is
 * synchronous: the first render already has texts and no Suspense fallback is needed.
 */
export function createI18nFrom(locale: SupportedLanguage, messages: Messages): I18n {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    resources: { [locale]: { translation: messages } },
    lng: locale,
    supportedLngs: supportedLanguages,
    fallbackLng: defaultLanguage,
    initAsync: false,
    interpolation: {
      // React escapes output already.
      escapeValue: false,
    },
  });
  return instance;
}
