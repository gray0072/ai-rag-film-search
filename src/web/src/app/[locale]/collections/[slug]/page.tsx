import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { SupportedLanguage } from "@/i18n/languages";
import { serverTranslation } from "@/i18n/server";
import { breadcrumbJsonLd, collectionJsonLd, graph } from "@/seo/jsonLd";
import { JsonLdScript } from "@/seo/JsonLdScript";
import { collectionDescription, collectionMetadata } from "@/seo/metadata";
import { absoluteUrl, collectionPath } from "@/seo/urls";
import { loadCollection } from "@/server/content";
import { pageLocale } from "@/server/locale";
import { CollectionPage } from "@/views/CollectionPage";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

/**
 * Like the movie pages: none is rendered at build time; each one on its first request, then served from the cache until
 * the collection changes (`collection:{slug}`, expired at once), its movies change (`movies`) or at most an hour.
 */
export function generateStaticParams() {
  return [];
}

export const revalidate = 3600;

async function collectionOf(locale: SupportedLanguage, slug: string) {
  return (await loadCollection(locale, slug)) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await pageLocale(params);
  const collection = await collectionOf(locale, (await params).slug);
  return collectionMetadata(serverTranslation(locale), locale, collection);
}

/**
 * FR-SEO-13: a published collection, rendered on the server: H1, the reviewed intro, the movies with prices and links,
 * the `CollectionPage` / `ItemList` and `BreadcrumbList` JSON-LD; a draft or an unknown slug → 404.
 */
export default async function CollectionRoute({ params }: Props) {
  const locale = await pageLocale(params);
  const collection = await collectionOf(locale, (await params).slug);
  const t = serverTranslation(locale);
  const url = absoluteUrl(collectionPath(collection.slug), locale);
  return (
    <>
      <JsonLdScript
        data={graph(
          collectionJsonLd({
            name: collection.title,
            description: collectionDescription(t, collection),
            url,
            locale,
            movies: collection.movies,
          }),
          breadcrumbJsonLd([
            { name: t("nav.catalog"), url: absoluteUrl("/", locale) },
            { name: collection.title, url },
          ]),
        )}
      />
      <CollectionPage collection={collection} />
    </>
  );
}
