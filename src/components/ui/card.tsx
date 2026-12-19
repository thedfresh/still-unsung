import type { ReactNode } from "react";

type CardTag = "div" | "article" | "section" | "li" | "aside";

/**
 * A card (round 3): white, a 1 px line, 8 px corners and the card shadow. With `stripe`, a 5 px
 * bar in the band colour runs down its left edge; the band comes from the theme class of the card
 * or of a parent (`bandThemeClass`).
 */
export function Card({
  as: Tag = "div",
  stripe = false,
  flush = false,
  className = "",
  children,
  ...aria
}: {
  as?: CardTag;
  stripe?: boolean;
  /** No padding, and the corners clip what is inside: for a card whose parts draw their own ground, such as a show card's header strip (HSA-585). */
  flush?: boolean;
  className?: string;
  children: ReactNode;
  "aria-labelledby"?: string;
  "aria-label"?: string;
  /** The shows list's browser filters find a show card by it and hide it (HSA-591). */
  "data-show"?: number;
  hidden?: boolean;
}) {
  const edge = stripe ? "border-l-5 border-l-band-bar" : "";
  const inside = flush ? "overflow-hidden" : "p-4 sm:px-5";
  return (
    <Tag {...aria} className={`rounded-card border border-line bg-paper shadow-card ${inside} ${edge} ${className}`.trim()}>
      {children}
    </Tag>
  );
}
