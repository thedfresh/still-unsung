"use client";

import { ErrorBody } from "@/components/ui/error-body";

/**
 * The error page of the public site (architecture P22, 6.2): plain words in the site frame. It
 * never shows the error, a record or a stack trace.
 */
export default function PublicError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorBody title="Something went wrong">
      <p className="text-body">The page could not be shown. Please try again in a moment.</p>
      <p>
        <button type="button" onClick={() => retry()} className="min-h-11 rounded-control bg-gold-darker px-4 font-semibold text-paper hover:bg-ink">
          Try again
        </button>
      </p>
    </ErrorBody>
  );
}
