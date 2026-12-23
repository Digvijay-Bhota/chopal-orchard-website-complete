import type { Metadata } from "next";
import TrackForm from "@/components/TrackForm";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata(
  "Track my order",
  "Check your apple order with your order number and phone number.",
  "/track"
);

export default function TrackPage() {
  return (
    <main className="wrap section max-w-md">
      <h1 className="page-title">Track my order</h1>
      <p className="lead">Enter your order number and the phone number used for the order.</p>
      <TrackForm />
    </main>
  );
}
