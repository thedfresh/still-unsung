import type { ReactNode } from "react";

// The site's look (HSA-618): cream with a tan line when off, dark gold with white words when on.
// No black fill. Purple is a band's colour, so no filter uses it.
// Every pill in the row has the same height and padding (HSA-624).
export const PILL = "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-pill border px-3 text-small font-medium";
export const PILL_OFF = "border-tan bg-cream text-ink hover:border-gold-darker";
export const PILL_ON = "border-gold-darker bg-gold-darker text-paper";

/** The mark of every drop-down in the pill row (HSA-624): an SVG chevron, 16 px, `aria-hidden`. The colour comes from the caller's text colour. */
export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={`size-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}

/** One pill: a toggle (`pressed`) or the opener of a panel (`expanded`). Dark gold when in use. */
export function Pill({ on, children, ...rest }: { on: boolean; children: ReactNode; onClick: () => void; "aria-pressed"?: boolean; "aria-expanded"?: boolean; "aria-controls"?: string; "data-pill"?: string; pillRef?: (node: HTMLButtonElement | null) => void }) {
  const { pillRef, ...props } = rest;
  return (
    <button type="button" ref={pillRef} {...props} className={`${PILL} ${on ? PILL_ON : PILL_OFF}`}>
      {children}
    </button>
  );
}

// A pill that holds a name or a date, in two parts: the words open its panel, the × removes them.
export const PICKED = `inline-flex shrink-0 items-center whitespace-nowrap rounded-pill border text-small font-medium ${PILL_ON}`;
export const PICKED_OPENER = "inline-flex min-h-[calc(2.25rem-2px)] cursor-pointer items-center gap-1 rounded-l-pill pr-1 pl-3";
export const PICKED_REMOVE = "inline-flex min-h-[calc(2.25rem-2px)] min-w-8 cursor-pointer items-center justify-center rounded-r-pill pr-2 pl-1 text-lead leading-none font-normal hover:bg-gold-dark";
