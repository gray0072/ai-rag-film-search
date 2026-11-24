import { createInstance, type i18n as I18n } from "i18next";
import { initReactI18next } from "react-i18next";
import { defaultLanguage, supportedLanguages, type SupportedLanguage } from "./languages";
import en from "./locales/en.json";
import ru from "./locales/ru.json";
import sv from "./locales/sv.json";

export const resources = {
  en: { translation: en },
  ru: { translation: ru },
  sv: { translation: sv },
} as const;

/**
 * A new i18next instance for one locale. The locale comes from the URL (`/`, `/ru`, `/sv`, spec 11 §3), so a server
 * render of one request never sees the language of another: every render tree gets its own instance instead of a
 * global one. Resources are bundled (three small JSON files), so initialization is synchronous: the first render
 * already has texts and no Suspense fallback is needed.
 */
export function createI18n(locale: SupportedLanguage): I18n {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    resources,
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
