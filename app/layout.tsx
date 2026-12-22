import type { ReactNode } from "react";
import { Inter, Playfair_Display } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { metadata, viewport, generateStructuredData } from "./metadata";
import "./globals.css";
import { jsonLd } from "@/lib/jsonLd";
import Script from "next/script";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

/** Root layout: fonts, structured data, header, footer and analytics. */

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

export { metadata, viewport };

export default function RootLayout({ children }: { children: ReactNode }) {
  const structuredData = generateStructuredData();

  return (
    <html lang="en-IN" className={`${inter.variable} ${playfair.variable}`}>
      <body className="antialiased" suppressHydrationWarning>
        {/* JSON-LD structured data */}
        {structuredData.map((data, index) => (
          <script
            key={index}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: jsonLd(data) }}
          />
        ))}
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-white focus:text-black focus:px-4 focus:py-2 focus:rounded"
        >
          Skip to content
        </a>
        <SiteHeader />
        <div id="content" tabIndex={-1}>
          {children}
        </div>
        <SiteFooter />
        {/* Razorpay checkout, loaded when the page is idle */}
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}