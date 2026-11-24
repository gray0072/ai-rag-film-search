import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useLocale } from "@/i18n/LocaleProvider";
import {
  languageCookie,
  languageNames,
  supportedLanguages,
  toSupportedLanguage,
} from "@/i18n/languages";
import { localizePath } from "@/i18n/paths";
import { useAppPath } from "@/lib/router";

/** The language cookie lives a year; it only decides where `/` and the payment return pages go (spec 11 §3). */
const cookieMaxAge = 365 * 24 * 60 * 60;

/**
 * Switches to the same page in another language (its own URL) and remembers the choice for `/`. The query string is
 * read when the language changes, not while rendering: a query-string hook would need a Suspense boundary on
 * prerendered pages and would leave the switcher out of their HTML.
 */
export function LanguageSwitcher() {
  const { t } = useTranslation();
  const locale = useLocale();
  const pathname = useAppPath();
  const router = useRouter();
  const id = useId();

  const onChange = (value: string) => {
    const next = toSupportedLanguage(value);
    document.cookie = `${languageCookie}=${next}; path=/; max-age=${cookieMaxAge}; samesite=lax`;
    // The same page under the other locale's URL; LocaleProvider switches the texts and refetches the queries.
    router.push(localizePath(pathname + window.location.search, next), { scroll: false });
  };

  return (
    <div className="flex items-center gap-1">
      <Languages className="size-4 text-muted-foreground" aria-hidden />
      <label htmlFor={id} className="sr-only">
        {t("language.label")}
      </label>
      <select
        id={id}
        value={locale}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="h-8 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {supportedLanguages.map((language) => (
          <option key={language} value={language} lang={language}>
            {languageNames[language]}
          </option>
        ))}
      </select>
    </div>
  );
}
