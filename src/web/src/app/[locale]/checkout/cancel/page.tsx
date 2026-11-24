import { ClientPage } from "@/components/app/ClientPage";
import { noindex } from "@/server/metadata";
import { CheckoutCancelPage } from "@/views/CheckoutCancelPage";

export const metadata = noindex;

export default function Page() {
  return (
    <ClientPage>
      <CheckoutCancelPage />
    </ClientPage>
  );
}
