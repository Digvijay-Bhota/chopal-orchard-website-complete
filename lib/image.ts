/**
 * Asks known image hosts for a smaller, modern-format copy. Links to other
 * hosts are returned unchanged.
 */
export function sizedImage(url: string, width: number) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "res.cloudinary.com" && parsed.pathname.includes("/image/upload/")) {
      parsed.pathname = parsed.pathname.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
    } else if (parsed.hostname === "images.unsplash.com") {
      parsed.searchParams.set("w", String(width));
      parsed.searchParams.set("q", "75");
      parsed.searchParams.set("auto", "format");
    } else {
      return url;
    }
    return parsed.toString();
  } catch {
    return url;
  }
}
