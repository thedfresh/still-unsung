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
  className = "",
  children,
  ...aria
}: {
  as?: CardTag;
  stripe?: boolean;
  className?: string;
  children: ReactNode;
  "aria-labelledby"?: string;
  "aria-label"?: string;
}) {
  const edge = stripe ? "border-l-5 border-l-band-bar" : "";
  return (
    <Tag {...aria} className={`rounded-card border border-line bg-paper p-4 shadow-card sm:px-5 ${edge} ${className}`.trim()}>
      {children}
    </Tag>
  );
}
