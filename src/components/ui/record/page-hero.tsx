import type { ReactNode } from "react";
import { BandHero } from "@/components/ui/band-hero";

/** A title longer than this many characters gets the smaller size, so it wraps in fewer lines (HSA-663). */
const LONG_TITLE = 30;

/**
 * The tinted header of a record page (HSA-663) and of a list page (HSA-670): the show page's band
 * (`BandHero`) across the whole width, under the site header. In it, in order: `top` (the
 * breadcrumb), the label line with `actions` at its right, the name as the `<h1>` in the heading
 * serif, the page's own lines (`header`), and the key facts in one row (`facts`, a `FactTiles`).
 * `belowFacts` closes the header on its bottom edge; with none, a small space does. Every public
 * page with a large title draws it through this part, never through a copy.
 */
export function PageHero({
  theme,
  name,
  label,
  top,
  actions,
  header,
  titleAside,
  facts,
  belowFacts,
}: {
  /** The band theme class of the page. */
  theme: string;
  /** The page's name: the `<h1>`. */
  name: string;
  /** The line above the name: "Band", "Venue". None: no label. */
  label?: ReactNode;
  /** Above the label line: the breadcrumb. */
  top?: ReactNode;
  /** At the right of the label line: the Edit link, a year's steps. */
  actions?: ReactNode;
  /** More lines in the header, under the name. */
  header?: ReactNode;
  /** Beside the title, at the right on a wide screen and under the header's lines on a phone (the song's lyrics link). */
  titleAside?: ReactNode;
  /** The key facts at the foot of the header: one row (`FactTiles`). */
  facts?: ReactNode;
  /** What fills the bottom of the header under the key facts (the song's year chart). */
  belowFacts?: ReactNode;
}) {
  const titleSize = name.length > LONG_TITLE ? "text-title sm:text-4xl lg:text-5xl" : "text-record-phone sm:text-record";
  const title = (
    // Beside an aside, the title takes the free width and shrinks first, so the aside stays at its right while both fit.
    <div className={`flex min-w-0 flex-col gap-2 ${titleAside ? "flex-[1_1_32rem]" : ""}`}>
      <h1 className={`break-words font-display font-semibold tracking-tight text-ink ${titleSize}`}>{name}</h1>
      {header}
    </div>
  );
  return (
    <BandHero
      theme={theme}
      band={label}
      // A page with no breadcrumb keeps its row empty, so every title starts at the same height (the drawings, HSA-670).
      top={top ?? <span aria-hidden="true" className="min-h-6" />}
      actions={actions}
      heading={
        titleAside ? (
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
            {title}
            {titleAside}
          </div>
        ) : (
          title
        )
      }
      facts={facts ? <div className="mt-4">{facts}</div> : null}
    >
      {belowFacts ?? <div className="pb-5" />}
    </BandHero>
  );
}
