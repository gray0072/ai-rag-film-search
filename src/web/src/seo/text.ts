/**
 * Length rules of titles and descriptions (spec 11 §5; tools/seo-audit checks them): search engines show about 60
 * characters of a title and 155 of a description.
 */
export const maxTitleLength = 65;
export const maxDescriptionLength = 155;
export const minDescriptionLength = 50;

/** Cuts a text at a word boundary to at most `max` characters, with an ellipsis when it was cut. */
export function cutAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) {
    return clean;
  }
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  const words = space > max / 2 ? cut.slice(0, space) : cut;
  return `${words.replace(/[\s,;:.!?—–-]+$/u, "")}…`;
}

/**
 * The first candidate that fits `maxTitleLength` (the full template, a shorter one, the bare name); when even the last
 * one is too long, it is cut at a word.
 */
export function fitTitle(candidates: readonly string[]): string {
  const fitting = candidates.find((title) => title.length <= maxTitleLength);
  return fitting ?? cutAtWord(candidates.at(-1) ?? "", maxTitleLength);
}

/** A meta description: the text cut to `maxDescriptionLength`; a short or missing text gets `tail` appended. */
export function describe(text: string | null | undefined, tail: string): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  const full = clean.length < minDescriptionLength ? `${clean} ${tail}`.trim() : clean;
  return cutAtWord(full, maxDescriptionLength);
}
