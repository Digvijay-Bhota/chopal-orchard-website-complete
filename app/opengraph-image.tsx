import { ImageResponse } from "next/og";
import { SHARE_ALT, SHARE_LINE, SHARE_SIZE } from "@/lib/pageMetadata";
import { SITE_NAME } from "@/lib/site";

/** The picture shown when a page is shared. Drawn once, at build time, from the site's colours. */

export const alt = SHARE_ALT;
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 90px",
          background: "#0a2217",
          color: "#ffffff",
        }}
      >
        {/* The mark from app/icon.svg */}
        <svg width="128" height="128" viewBox="0 0 64 64">
          <rect width="64" height="64" rx="14" fill="#184a33" />
          <path d="M8 46 26 20l9 13 6-8 15 21Z" fill="#fafaf9" />
          <circle cx="47" cy="17" r="6" fill="#c93030" />
        </svg>
        <div style={{ marginTop: 48, fontSize: 80 }}>{SITE_NAME}</div>
        <div style={{ width: 160, height: 8, margin: "32px 0", background: "#c93030" }} />
        <div style={{ fontSize: 40, color: "#dcefe1" }}>{SHARE_LINE}</div>
      </div>
    ),
    size
  );
}
