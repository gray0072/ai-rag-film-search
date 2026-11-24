import { ClientPage } from "@/components/app/ClientPage";
import { noindex } from "@/server/metadata";
import { CheckoutSuccessPage } from "@/views/CheckoutSuccessPage";

export const metadata = noindex;

export default function Page() {
  return (
    <ClientPage>
      <CheckoutSuccessPage />
    </ClientPage>
  );
}
