import { brandImage } from "@/seo/brandImage";

/** Drawn once at build time and served as a static file. */
export const dynamic = "force-static";

/** `/og-image.png`: the site image of Open Graph and Twitter cards (1200 x 630). */
export function GET() {
  return brandImage("og");
}
