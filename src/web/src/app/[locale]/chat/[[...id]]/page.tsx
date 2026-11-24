import { notFound } from "next/navigation";

/** `/chat` and `/chat/{id}`; the chat itself is rendered by the layout. */
export default async function ChatRoute({ params }: { params: Promise<{ id?: string[] }> }) {
  const { id = [] } = await params;
  if (id.length > 1) {
    notFound();
  }
  return null;
}
