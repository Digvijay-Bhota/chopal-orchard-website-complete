import type { NextConfig } from "next";

/** Security headers, sent with every page, API route and file. */

// `next dev` needs eval for hot reloading, and the analytics packages load their debug script from Vercel.
const dev = process.env.NODE_ENV === "development";

// Razorpay Checkout: its script, the payment window it opens, and the calls it makes about it.
const RAZORPAY = "https://*.razorpay.com";

const contentSecurityPolicy = [
  "default-src 'self'",
  // 'unsafe-inline' for Next's own inline scripts. A nonce would mean building every page on each visit.
  // api.razorpay.com because checkout.js loads some of its data as a script.
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://api.razorpay.com${
    dev ? " 'unsafe-eval' https://va.vercel-scripts.com" : ""
  }`,
  "style-src 'self' 'unsafe-inline'",
  // Any https image: the admin can paste a photo link from any site.
  "img-src 'self' data: https:",
  "font-src 'self'",
  // Vercel's analytics and speed scripts are on our own address once deployed.
  `connect-src 'self' ${RAZORPAY}`,
  `frame-src ${RAZORPAY}`,
  `form-action 'self' ${RAZORPAY}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites learn which site a visitor came from, never the page: order links are private.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // For browsers too old to read frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value:
      'camera=(), microphone=(), geolocation=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")',
  },
  // No includeSubDomains or preload: they would bind other subdomains, which may not all have https.
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Our own photos. Give a changed photo a new file name, as browsers keep these for a month.
      { source: "/photos/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
    ];
  },
};

export default nextConfig;
