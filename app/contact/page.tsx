import type { Metadata } from "next";
import DraftPage from "@/components/DraftPage";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = { title: "Contact Us (draft)", robots: { index: false } };

export default function Page() {
  return (
    <DraftPage title="Contact Us">
      <p>Message us on <a className="underline" href={whatsappLink("Hi! I have a question.")}>WhatsApp</a>.</p>
      <ul className="list-disc pl-6">
        <li>Business name: [legal name]</li>
        <li>Address: [full address], Chopal, Shimla, Himachal Pradesh</li>
        <li>Phone: [phone number]</li>
        <li>Email: [support email]</li>
        <li>Hours: [days and times]</li>
      </ul>
    </DraftPage>
  );
}
