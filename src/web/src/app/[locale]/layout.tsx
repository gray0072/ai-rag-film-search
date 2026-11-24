import "@/index.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { preconnect } from "react-dom";
import { AppProviders } from "@/components/app/AppProviders";
import { AppLayout } from "@/components/app/layout/AppLayout";
import { messagesOf } from "@/i18n";
import { supportedLanguages } from "@/i18n/languages";
import { serverTranslation } from "@/i18n/server";
import { tmdbImageOrigin } from "@/lib/tmdb";
import { loadFooterGenres } from "@/server/catalog";
import { publicBaseUrl } from "@/server/config";
import { pageLocale } from "@/server/locale";

/** One root layout per locale (`/`, `/ru`, `/sv`; spec 11 §3): `<html lang>` is the page's language. */
export function generateStaticParams() {
  return supportedLanguages.map((locale) => ({ locale }));
}

/**
 * Defaults of every page; the indexable pages set their own title, description, canonical, alternates and Open Graph
 * (`src/seo/metadata.ts`). `metadataBase` is the public origin (`SEO_PUBLIC_BASE_URL`, spec 11 §8).
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const t = serverTranslation(await pageLocale(params));
  return {
    metadataBase: new URL(publicBaseUrl()),
    title: t("app.name"),
    description: t("seo.siteDescription"),
    applicationName: t("app.name"),
    icons: { icon: { url: "/favicon.svg", type: "image/svg+xml" } },
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = await pageLocale(params);
  // Spec 11 §9: the posters (the LCP image of the movie page) come from the TMDB CDN.
  preconnect(tmdbImageOrigin);
  const genres = await loadFooterGenres(locale);
  return (
    <html lang={locale}>
      <body>
        <AppProviders locale={locale} messages={messagesOf(locale)}>
          <AppLayout genres={genres}>{children}</AppLayout>
        </AppProviders>
      </body>
    </html>
  );
}
