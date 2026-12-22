import type { Metadata } from "next";
import DraftPage from "@/components/DraftPage";

export const metadata: Metadata = { title: "Privacy Policy (draft)", robots: { index: false } };

export default function Page() {
  return (
    <DraftPage title="Privacy Policy">
      <p>
        We collect the name, email, phone number and address you enter in order to handle orders,
        tour bookings and wholesale enquiries. Payments are processed by Razorpay. Emails are sent
        through Resend. The site is hosted on Vercel and uses its analytics tools.
      </p>
      <ul className="list-disc pl-6">
        <li>Other services that receive data: [list]</li>
        <li>How long we keep data: [period]</li>
        <li>How to ask for your data to be corrected or deleted: [email]</li>
        <li>Person responsible: [name]</li>
      </ul>
    </DraftPage>
  );
}
