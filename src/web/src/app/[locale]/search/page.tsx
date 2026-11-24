import { ClientPage } from "@/components/app/ClientPage";
import { noindex } from "@/server/metadata";
import { SearchPage } from "@/views/SearchPage";

export const metadata = noindex;

export default function Page() {
  return (
    <ClientPage>
      <SearchPage />
    </ClientPage>
  );
}
