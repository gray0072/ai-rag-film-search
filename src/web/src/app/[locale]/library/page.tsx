import { ClientPage } from "@/components/app/ClientPage";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { noindex } from "@/server/metadata";
import { LibraryPage } from "@/views/LibraryPage";

export const metadata = noindex;

export default function Page() {
  return (
    <ClientPage>
      <RequireAuth>
        <LibraryPage />
      </RequireAuth>
    </ClientPage>
  );
}
