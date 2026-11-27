/**
 * Collection intros (I27) are plain text: paragraphs separated by blank lines, movie titles in `**bold**`. They are
 * rendered as text nodes (never as HTML, AGENTS.md "untrusted text"); these helpers split them.
 */

/** `**text**` with no space right inside the stars (as in Markdown, `** x **` is not bold). */
const bold = /\*\*([^*\s](?:[^*]*[^*\s])?)\*\*/;

export interface IntroSpan {
  text: string;
  bold: boolean;
}

/** Paragraphs of an intro, each a list of plain and bold spans; empty paragraphs are dropped. */
export function introParagraphs(intro: string): IntroSpan[][] {
  return intro
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph.length > 0)
    .map((paragraph) =>
      // With a capturing group, split puts the bold texts at the odd indexes.
      paragraph
        .split(bold)
        .map((text, index) => ({ text, bold: index % 2 === 1 }))
        .filter((span) => span.text.length > 0),
    );
}

/** The intro without markup, in one line: the meta description of the page. */
export function plainIntro(intro: string): string {
  return intro.replace(new RegExp(bold.source, "g"), "$1").replace(/\s+/g, " ").trim();
}
