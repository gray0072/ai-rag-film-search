import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { SupportedLanguage } from "@/i18n/languages";
import { serverTranslation } from "@/i18n/server";
import { breadcrumbJsonLd, graph, personJsonLd } from "@/seo/jsonLd";
import { JsonLdScript } from "@/seo/JsonLdScript";
import { personMetadata, personMovies } from "@/seo/metadata";
import { absoluteUrl, personPath } from "@/seo/urls";
import { loadPerson } from "@/server/catalog";
import { pageLocale } from "@/server/locale";
import { PersonPage } from "@/views/PersonPage";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

/**
 * Like the movie pages: none is rendered at build time; each one on its first request, then served from the cache until
 * the `movies` tag is revalidated (an import of their movies) or at most an hour (spec 11 §4).
 */
export function generateStaticParams() {
  return [];
}

export const revalidate = 3600;

async function personOf(locale: SupportedLanguage, slug: string) {
  return (await loadPerson(locale, slug)) ?? notFound();
}

/** Spec 11 §2: indexable from two movies, `noindex` below (thin content). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await pageLocale(params);
  const person = await personOf(locale, (await params).slug);
  return personMetadata(serverTranslation(locale), locale, person);
}

/**
 * FR-SEO-12: a person page, rendered on the server: H1, the person's movies by role with links to the movie pages, the
 * `ProfilePage` / `Person` and `BreadcrumbList` JSON-LD; unknown slug → 404.
 */
export default async function PersonRoute({ params }: Props) {
  const locale = await pageLocale(params);
  const person = await personOf(locale, (await params).slug);
  const t = serverTranslation(locale);
  return (
    <>
      <JsonLdScript
        data={graph(
          personJsonLd({
            person,
            name: t("seo.person.name", { name: person.name }),
            description: t("person.intro", { name: person.name }),
            locale,
            movies: personMovies(person),
          }),
          breadcrumbJsonLd([
            { name: t("nav.catalog"), url: absoluteUrl("/", locale) },
            { name: person.name, url: absoluteUrl(personPath(person.slug), locale) },
          ]),
        )}
      />
      <PersonPage person={person} />
    </>
  );
}
