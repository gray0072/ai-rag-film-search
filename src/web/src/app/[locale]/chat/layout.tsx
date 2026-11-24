import type { ReactNode } from "react";
import { ClientPage } from "@/components/app/ClientPage";
import { noindex } from "@/server/metadata";
import { ChatPage } from "@/views/ChatPage";

export const metadata = noindex;

/**
 * The chat lives in the layout, not in the page: a layout stays mounted while its pages change, so creating a
 * conversation (`/chat` → `/chat/{id}`, a replace in the middle of the streamed answer) keeps the stream and its state.
 */
export default function ChatLayout({ children }: { children: ReactNode }) {
  return (
    <ClientPage>
      <ChatPage />
      {children}
    </ClientPage>
  );
}
