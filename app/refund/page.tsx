import type { Metadata } from "next";
import DraftPage from "@/components/DraftPage";

export const metadata: Metadata = { title: "Refund and Cancellation Policy (draft)", robots: { index: false } };

export default function Page() {
  return (
    <DraftPage title="Refund and Cancellation Policy">
      <p>If you pay and we cannot supply your order, we will refund the payment.</p>
      <ul className="list-disc pl-6">
        <li>Cancellation allowed until: [stage or time]</li>
        <li>Damaged or spoiled fruit: report within [time] with [photos or other proof]</li>
        <li>Remedy: [refund or replacement]</li>
        <li>Refunds reach your account within: [number of days]</li>
        <li>Tour booking cancellations: [terms]</li>
      </ul>
    </DraftPage>
  );
}
