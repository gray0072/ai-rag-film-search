import { brandImage } from "@/seo/brandImage";

/** Drawn once at build time and served as a static file. */
export const dynamic = "force-static";

/** `/logo.png`: the logo of the `Organization` JSON-LD (512 x 512). */
export function GET() {
  return brandImage("logo");
}
