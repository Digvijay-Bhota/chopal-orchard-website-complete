"use client";

import { useEffect, useState } from "react";
import { sizedImage } from "@/lib/image";

/** Shows the photo behind the link being typed. Only https:// links are loaded. */
export default function PhotoPreview({ link }: { link: string }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);

  // Wait for typing to stop, so half-typed addresses are not requested.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFailed(false);
      setUrl(link.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [link]);

  if (!url) return null;
  if (!url.startsWith("https://")) {
    return <p className="mt-2 text-sm text-mist-600">A preview shows for links that start with https://</p>;
  }
  if (failed) {
    return (
      <p role="status" className="notice-warn mt-2">
        This photo could not be loaded. Check the link.
      </p>
    );
  }
  return (
    <img
      key={url}
      src={sizedImage(url, 800)}
      alt="Photo preview"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="mt-2 h-48 w-full rounded-xl bg-mist-100 object-contain"
    />
  );
}

/** The link to save, or undefined to leave the saved photos as they are. */
export function changedImages(link: string, saved: string[] = []) {
  const url = link.trim();
  if (url === (saved[0] ?? "")) return undefined;
  // Only the first photo is edited here; any others are kept.
  return [...(url ? [url] : []), ...saved.slice(1)];
}
