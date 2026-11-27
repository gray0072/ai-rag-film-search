import { introParagraphs } from "./intro";

/** A collection intro (I27): paragraphs with the movie titles in bold, as text nodes only. */
export function CollectionIntro({ intro }: { intro: string }) {
  return (
    <div className="flex flex-col gap-3 leading-relaxed text-muted-foreground">
      {introParagraphs(intro).map((spans, index) => (
        <p key={index}>
          {spans.map((span, spanIndex) =>
            span.bold ? (
              <strong key={spanIndex} className="font-semibold text-foreground">
                {span.text}
              </strong>
            ) : (
              <span key={spanIndex}>{span.text}</span>
            ),
          )}
        </p>
      ))}
    </div>
  );
}
