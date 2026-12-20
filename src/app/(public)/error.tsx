"use client";

import { ERROR_PAGE_WORDS, ErrorBody } from "@/components/ui/error-body";

/**
 * The error page of the public site: plain words in the site frame. It
 * never shows the error, a record or a stack trace.
 */
export default function PublicError({ retry }: { error: unknown; retry: () => void }) {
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
