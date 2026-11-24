"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, useMemo, useRef, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { setApiLanguage } from "@/api/client";
import { createI18n } from "./index";
import { defaultLanguage, type SupportedLanguage } from "./languages";

const LocaleContext = createContext<SupportedLanguage>(defaultLanguage);

/** The locale of the page (from its URL); also sent to the API as `Accept-Language`. */
export function useLocale(): SupportedLanguage {
  return use(LocaleContext);
}

/** Texts and number formats of the page's locale for everything below; one i18next instance per locale and tree. */
export function LocaleProvider({
  locale,
  children,
}: {
  locale: SupportedLanguage;
  children: ReactNode;
}) {
  const i18n = useMemo(() => createI18n(locale), [locale]);
  const queryClient = useQueryClient();
  const renderedLocale = useRef(locale);

  // Before any query of this render runs. Only the browser client reads it: server rendering never calls the
  // browser client.
  setApiLanguage(locale);

  // Server data depends on Accept-Language (translated titles), so it is refetched after a language switch.
  useEffect(() => {
    if (renderedLocale.current !== locale) {
      renderedLocale.current = locale;
      void queryClient.invalidateQueries();
    }
  }, [locale, queryClient]);

  return (
    <LocaleContext value={locale}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </LocaleContext>
  );
}
