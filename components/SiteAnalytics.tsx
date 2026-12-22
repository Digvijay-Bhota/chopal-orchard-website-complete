"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { analyticsUrl } from "@/lib/analyticsUrl";

function publicOnly<T extends { url: string }>(event: T) {
  const url = analyticsUrl(event.url);
  return url ? { ...event, url } : null;
}

export default function SiteAnalytics() {
  return (
    <>
      <Analytics beforeSend={publicOnly} />
      <SpeedInsights beforeSend={publicOnly} />
    </>
  );
}
