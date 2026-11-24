"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import type { Messages } from "@/i18n";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import type { SupportedLanguage } from "@/i18n/languages";
import { createQueryClient } from "./queryClient";

interface AppProvidersProps {
  locale: SupportedLanguage;
  /** The texts of the locale (`messagesOf(locale)` on the server). */
  messages: Messages;
  children: ReactNode;
  /** Tests pass their own client (no retries, isolated cache). */
  queryClient?: QueryClient;
}

/**
 * Client state of the app: TanStack Query for everything personal (cart, library, chat, the user) and the page's
 * locale. One query client per browser tab; on the server a new one per request, so nothing leaks between visitors.
 */
export function AppProviders({ locale, messages, children, queryClient }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createQueryClient());

  return (
    <QueryClientProvider client={client}>
      <LocaleProvider locale={locale} messages={messages}>
        {children}
      </LocaleProvider>
    </QueryClientProvider>
  );
}
