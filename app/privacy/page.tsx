import type { Metadata } from "next";
import PolicyPage, { PolicySection } from "@/components/PolicyPage";
import { EMAIL_KEPT_DAYS } from "@/lib/emailRetention";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata(
  "Privacy Policy",
  "What we save when you order, ask to visit or stay, enquire or review, and who handles it.",
  "/privacy"
);

export default function Page() {
  return (
    <PolicyPage title="Privacy Policy" updated="23 December 2026">
      <PolicySection
        heading="Orders and payment"
        items={[
          "For an order you give your name, email, phone number and delivery address. We save these with your order when you press Pay, even if you do not finish paying.",
          "Razorpay takes the payment, and its payment window is given your name, email and phone number. We keep the Razorpay order and payment IDs, the amounts and whether you paid. We do not see or store your card, bank or UPI PIN details.",
          "The page shown after payment has a private link. Anyone with that link can see the order number, its status, what was bought, the amounts and any delivery date, so do not share it. It shows your name, address, phone number, email and tracking details only after the phone number used for the order is entered.",
          "Track my order asks for your order number and phone number, and shows only the status and tracking link.",
        ]}
      />
      <PolicySection
        heading="Visit requests, stay requests and wholesale enquiries"
        items={[
          "A visit request saves your name, phone number, email, visit date and number of guests.",
          "A farm stay request, when we are taking them, saves your name, phone number, email, check-in and check-out dates, room or hall, number of people, whether you want meals and any note.",
          "A wholesale enquiry saves your business and contact details, delivery place and what you want to buy.",
          "Nothing is paid online for any of these. We are told by email, and we contact you.",
        ]}
      />
      <PolicySection
        heading="Reviews"
        items={[
          "To review an apple you give the order number and phone number of a paid order for it. We check them and do not save them with the review.",
          "We save your rating, title, words, the apple and the date, with a code made from your order. It stops a second review and lets us match a review to its order.",
          "A review is shown only after we approve it. Everyone can then see the rating, title, words, date and a Verified buyer mark, so do not put personal details in it.",
          "We can take a review off the site or delete it.",
        ]}
      />
      <PolicySection
        heading="Saved apples and cookies"
        items={[
          "Saved apples are kept only in your browser and are not sent to us. Clearing this site's data removes them.",
          "Our own code sets cookies only for signing in to the shop's admin pages. Razorpay's script may use its own cookies or storage.",
        ]}
      />
      <PolicySection
        heading="Analytics and IP address"
        items={[
          "We use Vercel Analytics and Speed Insights to count visits and measure how fast pages load. We cut off anything after a ? or # in the page address, where order links carry their details, and admin pages are not recorded.",
          "Your IP address is used to limit repeated requests. It is counted for up to 15 minutes by Upstash, or in our web server's memory, where it can stay until the server clears it or restarts. We do not save it in our database.",
          "Our service providers may keep their own logs.",
        ]}
      />
      <PolicySection
        heading="Email"
        items={[
          "We use Resend to email you about your order: when it is paid, sent and delivered.",
          "Resend also emails us about paid orders, refunds, visit requests, stay requests and wholesale enquiries. These emails contain the details, such as your name and phone number.",
          "A copy of each of these emails is kept in our database.",
          `After ${EMAIL_KEPT_DAYS} days, at the next daily clean-up, we remove the address, subject and text from that copy. A record with a reference, status and dates stays, so the same email is not sent twice.`,
        ]}
      />
      <PolicySection
        heading="Photos and scripts from other sites"
        items={[
          "Your browser loads some things straight from other sites, which then see your IP address: product and batch photos from the sites that host them, and Razorpay's payment script.",
          "Razorpay's script loads only once you choose a box and the delivery form opens.",
          "If you choose to message us on WhatsApp, WhatsApp handles that chat.",
        ]}
      />
      <PolicySection
        heading="How we use it and who handles it"
        items={[
          "We use your information to prepare, deliver and support your order or request.",
          "We do not sell your information or use it for advertising.",
          "Razorpay for payments, Resend for email, Vercel for hosting and analytics, Supabase for the database, and Upstash, if in use, for limiting repeated requests.",
          "Courier partners receive the delivery details they need.",
        ]}
      />
      <PolicySection
        heading="Your choices"
        items={[
          "Orders, requests and reviews are not deleted automatically. We keep records for as long as needed to serve your order and meet legal duties.",
          "Message us on WhatsApp to see, correct or delete your information.",
        ]}
      />
    </PolicyPage>
  );
}
