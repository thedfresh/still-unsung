import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The top of a band-coloured page (round 3): the band's tint across the whole width, under a 6 px
 * top border in the band colour. The second line (`band-bar2`, Dinosaurs' light blue) is drawn
 * just inside the top of the hero, as an inset 2 px shadow, not as a strip of its own (user,
 * 2026-12-05). An eyebrow names the band beside its dot, a link when `bandHref` is given; `actions`
 * sit at the right of the eyebrow (previous and next). The page gives the heading (`heading`, its
 * `<h1>`), the facts under it (`facts`, often a `PillList`), and anything that closes the hero
 * (`children`, such as the view tabs). `theme` is the band's class (`bandThemeClass`). Grey text on
 * the tint uses the body grey: the muted grey is under 4.5:1 there.
 */
export function BandHero({
  theme,
  band,
  bandHref,
  kind,
  actions,
  heading,
  facts,
  children,
}: {
  theme: string;
  band: string;
  bandHref?: string | null;
  /** Plain words after the band name in the eyebrow, such as the show type. */
  kind?: ReactNode;
  actions?: ReactNode;
  heading: ReactNode;
  facts?: ReactNode;
  children?: ReactNode;
}) {
  const name = (
    <>
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-band-bar ring-2 ring-paper" />
      {band}
    </>
  );
  return (
    <header data-band-hero="" className={`${theme} border-t-6 border-band-bar bg-band-bg shadow-[inset_0_2px_0_var(--band-bar2)]`}>
      <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-4 pt-5 sm:px-6 sm:pt-7 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-lead font-semibold text-band-ink sm:text-section">
            {bandHref ? (
              <Link href={bandHref} className="inline-flex min-h-6 items-center gap-2 text-band-ink underline underline-offset-3">
                {name}
              </Link>
            ) : (
              <span className="inline-flex items-center gap-2 text-band-ink">{name}</span>
            )}
            {kind ? <span className="font-sans text-small font-medium text-body">{kind}</span> : null}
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
