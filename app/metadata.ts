import type { Metadata, Viewport } from "next";

/**
 * Site metadata. Only facts that are known to be true belong here: no prices,
 * ratings, certificates, phone numbers or opening hours until confirmed.
 */

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0a09" },
  ],
};

const SITE_URL = "https://chopalorchard.com";
const DESCRIPTION = "Apples from our orchard in Chopal, Shimla, Himachal Pradesh.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Chopal Apple Orchard | Himalayan Apples from Shimla",
    template: "%s | Chopal Apple Orchard",
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: SITE_URL,
    siteName: "Chopal Apple Orchard",
    title: "Chopal Apple Orchard",
    description: DESCRIPTION,
  },
  alternates: { canonical: SITE_URL },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Chopal Orchard",
  },
};

export function generateStructuredData() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Chopal Apple Orchard",
      url: SITE_URL,
      address: {
        "@type": "PostalAddress",
        addressLocality: "Chopal",
        addressRegion: "Himachal Pradesh",
        addressCountry: "IN",
      },
    },
  ];
}
