import type { Metadata, Viewport } from "next";
import { HOME_TITLE } from "@/lib/pageMetadata";
import { ADDRESS, SITE_NAME, SITE_URL, WHATSAPP_NUMBER } from "@/lib/site";

/**
 * Site metadata. Only facts that are known to be true belong here: no prices,
 * ratings, certificates or opening hours until confirmed.
 */

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0a2217",
};

const DESCRIPTION = "Apples from our orchard in Chopal, Shimla, Himachal Pradesh.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: HOME_TITLE,
    template: "%s | Chopal Apple Orchard",
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Chopal Apple Orchard",
    title: "Chopal Apple Orchard",
    description: DESCRIPTION,
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Chopal Orchard",
  },
};

export function generateStructuredData() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      telephone: `+${WHATSAPP_NUMBER}`,
      address: {
        "@type": "PostalAddress",
        streetAddress: ADDRESS.street,
        addressLocality: "Chopal",
        addressRegion: ADDRESS.region,
        postalCode: ADDRESS.postalCode,
        addressCountry: "IN",
      },
    },
    { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: SITE_URL, inLanguage: "en-IN" },
  ];
}
