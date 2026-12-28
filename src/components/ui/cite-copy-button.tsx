"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { citationLead, dayIso, dayWords } from "@/lib/cite";

const noSubscribe = () => () => {};
const hasClipboard = () => Boolean(navigator.clipboard?.writeText);
const readersDay = () => dayIso(new Date());

/**
 * The citation text and the Copy button of the "Cite this page" block. The server draws the day in
 * its own zone (`serverDay`, an ISO day), so the words are in the page with no script. With
 * JavaScript the reader's own day replaces it; `useSyncExternalStore` makes the first browser
 * render match the server's, so there is no hydration mismatch. The Copy button needs the
 * browser's clipboard: where it is missing, the button is not there. It copies the same text the
 * page shows, and says "Copied" or "Could not copy" in a polite live region.
 */
export function CiteCopyButton({ title, url, siteName, serverDay }: { title: string; url: string; siteName: string; serverDay: string }) {
  const day = useSyncExternalStore(noSubscribe, readersDay, () => serverDay);
  const ready = useSyncExternalStore(noSubscribe, hasClipboard, () => false);
  const [status, setStatus] = useState<"copied" | "failed" | null>(null);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), status === "copied" ? 2000 : 5000);
    return () => clearTimeout(timer);
  }, [status]);
  const lead = citationLead({ title, url, siteName });
  const words = dayWords(day);
  return (
    <>
      <p data-testid="cite-citation" className="break-words">
        {lead}
        <time dateTime={day}>{words}</time>.
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {ready && (
          <button
            type="button"
            aria-label="Copy the citation"
            onClick={() => void navigator.clipboard.writeText(`${lead}${words}.`).then(() => setStatus("copied"), () => setStatus("failed"))}
            className="inline-flex min-h-6 items-center rounded-control border border-line px-3 py-1 text-small font-medium text-ink hover:bg-paper"
          >
            Copy
          </button>
        )}
        <span role="status" className="text-small text-muted">
          {status === "copied" ? "Copied" : status === "failed" ? "Could not copy. Select the text instead." : ""}
        </span>
      </div>
    </>
  );
}
