"use client";

import { ReactNode, useState } from "react";

/** A copy button, with anything passed in shown beside it. */
export default function CopyOrderNumber({ value, children }: { value: string; children?: ReactNode }) {
  const [message, setMessage] = useState("");

  async function copy() {
    setMessage("");
    try {
      // Throws if the browser has no clipboard or refuses.
      await navigator.clipboard.writeText(value);
      setMessage("Copied");
    } catch {
      setMessage("Could not copy. Select the number above.");
    }
  }

  return (
    <>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <button type="button" onClick={copy} className="btn-outline">
          Copy order number
        </button>
        {children}
      </div>
      <p role="status" className="mt-2 text-sm font-semibold text-mist-700">
        {message}
      </p>
    </>
  );
}
