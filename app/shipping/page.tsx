import type { Metadata } from "next";
import DraftPage from "@/components/DraftPage";

export const metadata: Metadata = { title: "Shipping Policy (draft)", robots: { index: false } };

export default function Page() {
  return (
    <DraftPage title="Shipping Policy">
      <p>Apples are sold in 5 kg and 10 kg boxes.</p>
      <ul className="list-disc pl-6">
        <li>Areas we deliver to: [list]</li>
        <li>Dispatch time after payment: [number of days]</li>
        <li>Delivery time: [number of days]</li>
        <li>Delivery charges: [amount, or whether included in the price]</li>
        <li>Courier partners: [names]</li>
      </ul>
    </DraftPage>
  );
}
