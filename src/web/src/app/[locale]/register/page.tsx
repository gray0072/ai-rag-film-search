import { ClientPage } from "@/components/app/ClientPage";
import { noindex } from "@/server/metadata";
import { RegisterPage } from "@/views/RegisterPage";

export const metadata = noindex;

export default function Page() {
  return (
    <ClientPage>
      <RegisterPage />
    </ClientPage>
  );
}
