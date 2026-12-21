import type { Metadata } from "next";
import DraftPage from "@/components/DraftPage";

export const metadata: Metadata = { title: "Terms of Service (draft)", robots: { index: false } };

export default function Page() {
  return (
    <DraftPage title="Terms of Service">
      <p>Prices are in Indian rupees. An order is confirmed only after payment succeeds.</p>
      <p>Fruit is a natural product, so size and colour vary.</p>
      <ul className="list-disc pl-6">
        <li>Seller: [legal name and address]</li>
        <li>Registrations: [GST, FSSAI or other numbers, if held]</li>
        <li>Courts with jurisdiction: [place]</li>
      </ul>
    </DraftPage>
  );
}
