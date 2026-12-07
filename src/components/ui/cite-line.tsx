"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { SITE_NAME } from "@/lib/site-config";

const subscribe = () => () => {};

/**
 * The small "How to cite this page" line in the footer, the same on every public page. The page
 * address and title come from the browser, so the footer needs no per-page data and stays one
 * shared component. It shows after the page loads; the server sends nothing for it.
 */
export function CiteLine() {
  const path = usePathname();
  const origin = useSyncExternalStore(subscribe, () => window.location.origin, () => null);
  const title = useSyncExternalStore(subscribe, () => document.title, () => "");
  if (origin === null) return null;
  const url = `${origin}${path}`;
  const name = title.replace(new RegExp(`\\s*[|\\u2013\\u2014-]\\s*${SITE_NAME}$`), "");
  const accessed = new Date().toISOString().slice(0, 10);
  return (
    <p data-testid="cite-line" className="break-words text-muted">
      <span className="font-semibold">How to cite this page:</span> {SITE_NAME}, &ldquo;{name || SITE_NAME}&rdquo;,{" "}
      <a href={url} className="underline underline-offset-3 hover:text-gold-darker">
        {url}
      </a>
      , accessed {accessed}.
    </p>
  );
}
