/** Search and sharing details of a page. Only facts the site already states belong here. */

import type { Metadata } from "next";
import { SITE_NAME } from "./site";

export const HOME_TITLE = `${SITE_NAME} | Himalayan Apples from Shimla`;

/** The line on the default share picture (app/opengraph-image.tsx), which is also the home page's heading. */
export const SHARE_LINE = "Apples from our orchard in Chopal";
export const SHARE_SIZE = { width: 1200, height: 630 };
export const SHARE_ALT = `${SITE_NAME}. ${SHARE_LINE}.`;
export const SHARE_IMAGE = { url: "/opengraph-image", ...SHARE_SIZE, alt: SHARE_ALT, type: "image/png" };

/**
 * A page's `openGraph` replaces the layout's whole object, so the picture and site name are repeated
 * here. Twitter's card is filled in by Next from the same values.
 */
export function pageMetadata(title: string, description: string, path?: string): Metadata {
  return {
    title: title === HOME_TITLE ? { absolute: title } : title,
    description,
    ...(path ? { alternates: { canonical: path } } : {}),
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: SITE_NAME,
      title,
      description,
      url: path,
      images: [SHARE_IMAGE],
    },
  };
}
