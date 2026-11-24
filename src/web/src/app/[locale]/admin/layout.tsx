import type { ReactNode } from "react";
import { ClientPage } from "@/components/app/ClientPage";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { noindex } from "@/server/metadata";

export const metadata = noindex;

/** Admin pages (I22): `AdminLayout` lets only users with the admin role in; the API checks the role again. */
export default function AdminRouteLayout({ children }: { children: ReactNode }) {
  return (
    <ClientPage>
      <AdminLayout>{children}</AdminLayout>
    </ClientPage>
  );
}
