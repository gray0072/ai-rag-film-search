"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, useMemo, useRef, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { setApiLanguage } from "@/api/client";
import type { Messages } from "./index";
import { createI18nFrom } from "./instance";
import { defaultLanguage, type SupportedLanguage } from "./languages";

const LocaleContext = createContext<SupportedLanguage>(defaultLanguage);

/** The locale of the page (from its URL); also sent to the API as `Accept-Language`. */
export function useLocale(): SupportedLanguage {
  return use(LocaleContext);
}

/** Texts and number formats of the page's locale for everything below; one i18next instance per locale and tree. */
export function LocaleProvider({
  locale,
  messages,
  children,
}: {
  locale: SupportedLanguage;
  /** The texts of `locale`, from the server (the client bundle carries no texts of its own). */
  messages: Messages;
  children: ReactNode;
}) {
  const i18n = useMemo(() => createI18nFrom(locale, messages), [locale, messages]);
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
