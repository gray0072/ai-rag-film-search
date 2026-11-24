import { ClientPage } from "@/components/app/ClientPage";
import { noindex } from "@/server/metadata";
import { CartPage } from "@/views/CartPage";

export const metadata = noindex;

export default function Page() {
  return (
    <ClientPage>
      <CartPage />
    </ClientPage>
  );
}
