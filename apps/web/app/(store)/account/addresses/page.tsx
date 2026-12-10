import type { Metadata } from "next";
import { AddressesView } from "../../../../features/shop/views/addresses-view";

export const metadata: Metadata = { title: "My addresses" };

export default function Page() {
  return <AddressesView />;
}
