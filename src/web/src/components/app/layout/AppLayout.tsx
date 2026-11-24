import type { ReactNode } from "react";
import { Footer } from "./Footer";
import { Header } from "./Header";

/** Header, page and footer. A server component: the header and the footer are client islands. */
export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <Footer />
    </div>
  );
}
