import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Page() {
  return (
    <PolicyPage title="Privacy Policy">
      <PolicySection
        heading="What we collect"
        items={[
          "The name, email, phone number and address you enter for an order, visit request or wholesale enquiry.",
          "Your IP address, used briefly to limit spam and abuse.",
          "Payments are handled by Razorpay. We do not see or store your card, bank or UPI PIN details.",
        ]}
      />
      <PolicySection
        heading="How we use it"
        items={[
          "To prepare, deliver and support your order or request.",
          "We do not sell your information or use it for advertising.",
        ]}
      />
      <PolicySection
        heading="Who else handles it"
        items={[
          "Razorpay for payments, Resend for order emails, Vercel for hosting and analytics, and Supabase for the database.",
          "Courier partners receive the delivery details they need.",
        ]}
      />
      <PolicySection
        heading="Your choices"
        items={[
          "We keep records for as long as needed to serve your order and meet legal duties.",
          "Message us on WhatsApp to see, correct or delete your information.",
        ]}
      />
    </PolicyPage>
  );
}
