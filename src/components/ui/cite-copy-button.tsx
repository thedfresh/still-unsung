"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};
const hasClipboard = () => Boolean(navigator.clipboard?.writeText);

/**
 * The Copy button of the "Cite this page" block. It needs the browser's clipboard, so the server
 * draws nothing: with no JavaScript the button is not there. It copies the whole citation with
 * its address, and says "Copied" for a moment in a polite live region.
 */
export function CiteCopyButton({ text }: { text: string }) {
  // False on the server and in the first browser render, then true where the clipboard exists.
  const ready = useSyncExternalStore(noSubscribe, hasClipboard, () => false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  if (!ready) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false))}
        className="inline-flex min-h-6 items-center rounded-control border border-line px-3 py-1 text-small font-medium text-ink hover:bg-paper"
      >
        Copy
      </button>
      <span role="status" className="text-small text-muted">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}
