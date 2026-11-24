import { ClientPage } from "@/components/app/ClientPage";
import { noindex } from "@/server/metadata";
import { LoginPage } from "@/views/LoginPage";

export const metadata = noindex;

export default function Page() {
  return (
    <ClientPage>
      <LoginPage />
    </ClientPage>
  );
}
