"use client";

import { useEffect } from "react";
import { reportCaughtErrorLazily } from "@/lib/reporting/lazy-browser";

/**
 * The page for an error in the root layout: it replaces the whole document, so it brings its own
 * `<html>` and `<body>` and no styles. Plain words only: never the error, a record or a stack
 * trace (HSA-27).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportCaughtErrorLazily(error), [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: "0 auto", maxWidth: "40rem", padding: "1.5rem" }}>
        <h1>Something went wrong</h1>
        <p>The page could not be shown. Please try again in a moment.</p>
        <p>
          <button type="button" onClick={() => retry()} style={{ minHeight: "2.75rem", padding: "0 1rem", fontSize: "1rem" }}>
            Try again
          </button>
        </p>
      </body>
    </html>
  );
}
