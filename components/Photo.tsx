"use client";

import { ImgHTMLAttributes, useEffect, useRef, useState } from "react";

/** An image that says so plainly when it cannot be loaded. */
export default function Photo({
  src,
  alt,
  className = "",
  ...rest
}: ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [brokenSrc, setBrokenSrc] = useState("");

  // On server-rendered pages the image can fail before React is listening.
  useEffect(() => {
    const image = ref.current;
    if (image?.complete && !image.naturalWidth) image.decode().catch(() => setBrokenSrc(src));
  }, [src]);

  if (brokenSrc === src) {
    return (
      <div className={`flex items-center justify-center bg-mist-100 text-sm text-mist-600 ${className}`}>
        Photo not available
      </div>
    );
  }
  return <img {...rest} ref={ref} src={src} alt={alt} className={className} onError={() => setBrokenSrc(src)} />;
}
