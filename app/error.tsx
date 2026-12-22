"use client";

import { useEffect } from "react";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  // A page that fails on the server arrives without a title.
  useEffect(() => {
    document.title = "Something went wrong | Chopal Apple Orchard";
  }, []);

  return (
    <main className="wrap section max-w-xl text-center">
      <h1 className="page-title">Something went wrong</h1>
      <p className="lead mx-auto">Please try again. If you have paid, do not pay again; contact us first.</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" onClick={reset} className="btn-primary">
          Try again
        </button>
        <a href="/contact" className="btn-outline">
          Contact us
        </a>
      </div>
    </main>
  );
}
