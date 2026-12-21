"use client";

import { useEffect } from "react";
import { BAR_ID, clearBar, showBar } from "@/public-server/browser/loading-bar";

/** How many parts of the page wait now. */
let waiting = 0;

/**
 * The loading bar of the public site (HSA-619) across the top of the admin while this part is on
 * the page. A tapped link shows it, then the loading state of the page it opens: the bar goes on
 * growing from one to the other, and goes when nothing waits.
 */
export function LoadingBar() {
  useEffect(() => {
    waiting += 1;
    if (!document.getElementById(BAR_ID)) showBar(document, window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    return () => {
      waiting -= 1;
      // After this update: the next part that waits may take the bar over in it.
      setTimeout(() => {
        if (waiting === 0) clearBar(document);
      });
    };
  }, []);
  return null;
}
