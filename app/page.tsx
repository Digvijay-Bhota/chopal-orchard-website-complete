import type { Metadata } from "next";
import HeroSection from "@/components/HeroSection";
import AppleShowcase from "@/components/AppleShowcase";
import HowItWorks from "@/components/HowItWorks";
import Orchard from "@/components/Orchard";
import EcoTourismBooking from "@/components/EcoTourismBooking";
import B2BInquiryForm from "@/components/B2BInquiryForm";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: SITE_URL } };

export default function Home() {
  return (
    <main>
      <HeroSection />
      <AppleShowcase />
      <HowItWorks />
      <Orchard />
      <EcoTourismBooking />
      <B2BInquiryForm />
    </main>
  );
}
