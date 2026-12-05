import type { ReactNode } from "react";

/**
 * The top of a band-coloured page (round 3): the band's tint across the whole width, under a 6 px
 * bar in the band colour with a thin second line (`band-bar2`, Dinosaurs' light blue). An eyebrow
 * names the band beside its dot. The page gives the heading (`heading`, its `<h1>`), the facts
 * under it (`facts`, often a `PillList`), and anything that closes the hero (`children`, such as
 * the view tabs). `theme` is the band's class (`bandThemeClass`). Grey text on the tint uses the
 * body grey: the muted grey is under 4.5:1 there.
 */
export function BandHero({
  theme,
  band,
  kind,
  heading,
  facts,
  children,
}: {
  theme: string;
  band: string;
  /** Plain words after the band name in the eyebrow, such as the show type. */
  kind?: ReactNode;
  heading: ReactNode;
  facts?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className={`${theme} bg-band-bg`}>
      <div aria-hidden="true" className="h-1.5 bg-band-bar" />
      <div aria-hidden="true" className="h-0.5 bg-band-bar2" />
      <div className="mx-auto flex w-full max-w-site flex-col gap-4 px-4 pt-5 sm:px-6 sm:pt-7">
        <p className="flex flex-wrap items-center gap-3 text-small font-semibold uppercase tracking-wider">
          <span className="inline-flex items-center gap-2 text-band-ink">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-band-bar ring-2 ring-paper" />
            {band}
          </span>
          {kind ? <span className="font-medium text-body">{kind}</span> : null}
        </p>
        {heading}
        {facts}
        {children ?? <div className="pb-2" />}
      </div>
    </header>
  );
}
