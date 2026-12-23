import type { Metadata } from "next";
import HeroSection from "@/components/HeroSection";
import AppleShowcase from "@/components/AppleShowcase";
import HowItWorks from "@/components/HowItWorks";
import OurStory from "@/components/OurStory";
import Orchard from "@/components/Orchard";
import Varieties from "@/components/Varieties";
import EcoTourismBooking from "@/components/EcoTourismBooking";
import FarmStay from "@/components/FarmStay";
import B2BInquiryForm from "@/components/B2BInquiryForm";
import SendAWord from "@/components/SendAWord";
import { HOME_TITLE, pageMetadata } from "@/lib/pageMetadata";
import { farmStayOpen, visitsPaused, wholesalePaused } from "@/lib/pause";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = pageMetadata(
  HOME_TITLE,
  "Apples from our orchard in Chopal, Shimla, Himachal Pradesh. Choose a 5 kg or 10 kg box and pay online.",
  SITE_URL
);

export default function Home() {
  return (
    <main>
      <HeroSection />
      <AppleShowcase />
      <HowItWorks />
      <OurStory />
      <Orchard />
      <Varieties />
      <EcoTourismBooking paused={visitsPaused()} />
      <FarmStay open={farmStayOpen()} />
      <B2BInquiryForm paused={wholesalePaused()} />
      <SendAWord />
    </main>
  );
}
