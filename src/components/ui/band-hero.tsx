import Link from "next/link";
import type { ReactNode } from "react";
import { QUIET_LINK } from "@/components/ui/styles";

/**
 * The top of a band-coloured page (round 3): the band's tint across the whole width, under a 6 px
 * top border in the band colour. The second line (`band-bar2`, Dinosaurs' light blue) is drawn
 * just inside the top of the hero, as an inset 2 px shadow, not as a strip of its own (user,
 * 2026-12-05). `top` comes first (the previous and next show); then a line names the band in its
 * ink, a link when `bandHref` is given, with `actions` at its right (the edit link; HSA-570). The page gives the heading (`heading`, its
 * `<h1>`), the facts under it (`facts`, often a `PillList`), and anything that closes the hero
 * (`children`, such as the view tabs). `theme` is the band's class (`bandThemeClass`). Grey text on
 * the tint uses the body grey: the muted grey is under 4.5:1 there. A record page (HSA-663) gives
 * its kind label as `band` (or none) and `width="site"`, its own column.
 */
export function BandHero({
  theme,
  band,
  bandHref,
  kind,
  top,
  actions,
  heading,
  facts,
  width = "page",
  children,
}: {
  theme: string;
  /** The eyebrow's first words: the band's name, or a record page's kind label. None: only `kind` and `actions`. */
  band?: ReactNode;
  bandHref?: string | null;
  /** Plain words after the band name in the eyebrow, such as the show type. */
  kind?: ReactNode;
  /** Above the band's line, such as the previous and next show (HSA-570). */
  top?: ReactNode;
  actions?: ReactNode;
  heading: ReactNode;
  facts?: ReactNode;
  /** The column the content lines up with: the show page's (`page`) or a record page's (`site`). */
  width?: "page" | "site";
  children?: ReactNode;
}) {
  const name = <>{band}</>;
  return (
    <header data-band-hero="" className={`${theme} border-t-6 border-band-bar bg-band-bg shadow-[inset_0_2px_0_var(--band-bar2)]`}>
      <div className={`mx-auto flex w-full flex-col gap-1 px-4 pt-3 sm:px-6 sm:pt-5 ${width === "page" ? "max-w-page lg:px-10" : "max-w-site"}`}>
        {top ? <div className="mb-3 flex">{top}</div> : null}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-band-ink">
            {bandHref ? (
              <Link href={bandHref} className={`inline-flex min-h-6 items-center gap-2 text-band-ink ${QUIET_LINK}`}>
                {name}
              </Link>
            ) : band ? (
              <span className="inline-flex items-center gap-2 text-band-ink">{name}</span>
            ) : null}
            {kind ? <span className="text-small font-medium text-body">{kind}</span> : null}
          </p>
          {actions}
        </div>
        {heading}
        {facts}
        {children ?? <div className="pb-2" />}
      </div>
    </header>
  );
}
