import { serializeJsonLd, type JsonLd } from "./jsonLd";

/** JSON-LD of a server page. The text is escaped by `serializeJsonLd` (no `<`), so it cannot end the script tag. */
export function JsonLdScript({ data }: { data: JsonLd }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
