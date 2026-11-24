import { NotFoundPage } from "@/views/NotFoundPage";

/** HTTP 404 with the store's layout; Next.js adds `noindex` to it. */
export default function NotFound() {
  return <NotFoundPage />;
}
