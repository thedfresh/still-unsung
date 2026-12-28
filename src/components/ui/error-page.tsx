"use client";

import { useEffect } from "react";
import { ERROR_PAGE_WORDS, ErrorBody } from "@/components/ui/error-body";
import { reportBrowserError } from "@/lib/reporting/browser";

/**
 * The body of an error boundary's page (the public site's and the admin's): plain words and a
 * retry button, and one report of the error when reporting is on (HSA-27). It never shows the
 * error, a record or a stack trace.
 */
export function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportBrowserError(error), [error]);
  return (
    <ErrorBody title={ERROR_PAGE_WORDS.title}>
      <p className="text-body">{ERROR_PAGE_WORDS.text}</p>
      <p>
        <button type="button" onClick={() => retry()} className="min-h-11 rounded-control bg-gold-darker px-4 font-semibold text-paper hover:bg-ink">
          Try again
        </button>
      </p>
    </ErrorBody>
  );
}
