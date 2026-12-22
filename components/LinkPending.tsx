"use client";

import { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";

/** Inside a Link: shows that the next page is on its way. It always takes its space, so nothing moves. */
export default function LinkPending({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <Loader2 aria-hidden data-pending={pending} className={`h-4 w-4 shrink-0 ${pending ? "animate-spin" : "invisible"} ${className}`} />
  );
}
