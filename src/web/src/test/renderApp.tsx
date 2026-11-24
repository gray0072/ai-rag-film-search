import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { useEffect } from "react";
import { AppProviders } from "@/components/app/AppProviders";
import { messagesOf } from "@/i18n";
import { AppLayout } from "@/components/app/layout/AppLayout";
import { splitLocale } from "@/i18n/paths";
import { AppRoutes, routeParams } from "./appRoutes";
import { memoryRouter, usePathname } from "./memoryRouter";

/** The app as `app/[locale]/layout.tsx` renders it: the locale comes from the URL, so `/ru/cart` is Russian. */
function TestApp({ queryClient }: { queryClient: QueryClient }) {
  const { locale } = splitLocale(usePathname());

  // <html lang={locale}> of the root layout.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <AppProviders locale={locale} messages={messagesOf(locale)} queryClient={queryClient}>
      <AppLayout>
        <AppRoutes />
      </AppLayout>
    </AppProviders>
  );
}

/**
 * Renders the whole app (providers, layout, the page of the URL) at the given URL, e.g. `/cart` or `/ru/cart`.
 * `router.state.location` is the current URL after navigations.
 */
export function renderApp(url = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  memoryRouter.reset(url, routeParams);

  const router = {
    get state() {
      return { location: { pathname: memoryRouter.pathname, search: memoryRouter.search } };
    },
  };

  return { router, ...render(<TestApp queryClient={queryClient} />) };
}
