import { ImageResponse } from "next/og";

/** The brand name: the same in every language, so not in the i18n resources. */
const brand = "FilmSearch";

/** The mark of `public/favicon.svg` (a screen with a play triangle), drawn at `size` pixels. */
function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect width="32" height="32" rx="6" fill="#18181b" />
      <rect
        x="7"
        y="9"
        width="18"
        height="14"
        rx="2"
        fill="none"
        stroke="#fafafa"
        strokeWidth="2"
      />
      <path d="M14 13v6l5-3z" fill="#fafafa" />
    </svg>
  );
}

/**
 * Raster brand images for crawlers (spec 11 §5, §6): Open Graph and Twitter need PNG or JPEG, not SVG. Drawn by
 * `next/og` at build time (the routes are static), so there is no image file to keep in step with the favicon.
 */
export function brandImage(kind: "og" | "logo"): ImageResponse {
  if (kind === "logo") {
    return new ImageResponse(<Mark size={512} />, { width: 512, height: 512 });
  }
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 48,
        backgroundColor: "#fafafa",
        color: "#18181b",
        fontSize: 112,
        fontWeight: 700,
      }}
    >
      <Mark size={180} />
      <span>{brand}</span>
    </div>,
    { width: 1200, height: 630 },
  );
}
