import { notFound } from "next/navigation";

/** Any other path, also an unknown language prefix (`/de/…` arrives here as `/en/de/…`): HTTP 404. */
export default function UnknownRoute() {
  notFound();
}
