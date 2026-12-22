"use client";

/** Shown if the layout itself fails, so it uses nothing from the rest of the site. */
export default function GlobalError({ retry }: { error: Error; retry: () => void }) {
  const button = { minHeight: 48, padding: "0 24px", fontSize: 16, cursor: "pointer" };

  return (
    <html lang="en-IN">
      <head>
        <title>Something went wrong | Chopal Apple Orchard</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body style={{ margin: 0, padding: "48px 16px", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <main>
          <h1>Something went wrong</h1>
          <p>Please try again. If you have paid, do not pay again; contact us first.</p>
          <p>
            <button type="button" onClick={retry} style={button}>
              Try again
            </button>
          </p>
          <p>
            <a href="/contact" style={{ display: "inline-block", padding: "12px 0" }}>
              Contact us
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
