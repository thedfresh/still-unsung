"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A row that scrolls sideways, opened with its `aria-current` item in view (the year strip, at
 * phone width). It sets the row's own `scrollLeft`, so the page never moves vertically.
 */
export function ScrollRow({ children, className }: { children: ReactNode; className: string }) {
  const row = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = row.current;
    const here = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !here) return;
    const listBox = list.getBoundingClientRect();
    const hereBox = here.getBoundingClientRect();
    // Centre the item in the row; the browser clamps the value at both ends.
    list.scrollLeft += hereBox.left - listBox.left - (listBox.width - hereBox.width) / 2;
  }, []);
  return (
    <ol ref={row} role="list" data-year-strip className={className}>
      {children}
    </ol>
  );
}
