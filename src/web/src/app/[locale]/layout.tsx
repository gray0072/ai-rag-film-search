import "@/index.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppProviders } from "@/components/app/AppProviders";
import { AppLayout } from "@/components/app/layout/AppLayout";
import { supportedLanguages } from "@/i18n/languages";
import { serverTranslation } from "@/i18n/server";
import { pageLocale } from "@/server/locale";

/** One root layout per locale (`/`, `/ru`, `/sv`; spec 11 §3): `<html lang>` is the page's language. */
export function generateStaticParams() {
  return supportedLanguages.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const t = serverTranslation(await pageLocale(params));
  return {
    title: t("app.name"),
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
  return (
    <html lang={locale}>
      <body>
        <AppProviders locale={locale}>
          <AppLayout>{children}</AppLayout>
        </AppProviders>
      </body>
    </html>
  );
}
