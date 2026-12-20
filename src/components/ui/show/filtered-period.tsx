"use client";

import { useMemo } from "react";
import { useGoTo } from "@/components/ui/page-address";
import { CardsStyle } from "@/components/ui/show/cards-style";
import { NO_BROWSER_FILTER, periodFilterHref, periodFilterOf, showsWithYearsHref, unpackFlags, type CardSection, type PackedFlags } from "@/lib/shows/show-filters";
import { parseShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { useAddressFilter } from "./address-filter";
import { PillBar } from "./pill-bar";
import type { PeriodStep } from "./period-pill";

/** A page before or after this one: its path and its words. */
export interface PeriodLink {
  path: string;
  words: string;
}

/** What the server sends a year, month or day page's pill row (HSA-594). */
export interface FilteredPeriodBase {
  /** The page's path: `/shows/1978`. */
  path: string;
  /** "1978", "May 1978". */
  words: string;
  year: number;
  before: PeriodLink | null;
  after: PeriodLink | null;
  /** The facts of the page's shows, packed (`packFlags`). */
  flags: PackedFlags;
  /** The facts of every listed show, for the year pickers and the year chart, packed. */
  every: PackedFlags;
  span: YearSpan | null;
  /** The cards' sections (the timeline's months) and the shows in each, so a section with no card shown hides too. */
  groups: CardSection[];
}

/**
 * The pill row of a year, month or day page (HSA-594), over the page's full cards. The cards are
 * the server's HTML, after the row and outside it (an island holds only the row, HSA-606). Band,
 * Kind of show, Has a recording and Has a setlist hide cards at once, in the browser: one style
 * hides each card and each month left with no card, by its id. The address follows
 * (`useAddressFilter`). The Years pill reads the period, with ‹ › to the pages before and after,
 * which keep the filters. A new span in its pickers goes to the shows page (HSA-618). The count
 * changes at once; the cards follow a frame later (`CardsStyle`).
 */
export function FilteredPeriod({ base }: { base: FilteredPeriodBase }) {
  const goTo = useGoTo();
  const [filter, setFilter] = useAddressFilter(
    (params) => periodFilterOf(parseShowListQuery(params)),
    (next) => periodFilterHref(base.path, next),
  );
  const flags = useMemo(() => unpackFlags(base.flags), [base.flags]);
  const every = useMemo(() => unpackFlags(base.every), [base.every]);
  const step = (link: PeriodLink | null): PeriodStep | null => (link ? { href: periodFilterHref(link.path, filter), words: link.words } : null);

  return (
    <>
      <PillBar
        scope={{
          flags,
          span: base.span,
          period: { words: base.words, year: base.year, before: step(base.before), after: step(base.after), every, onYears: (years) => goTo(showsWithYearsHref(filter, years)) },
        }}
        filter={filter}
        onFilter={setFilter}
        clearHref={periodFilterHref(base.path, NO_BROWSER_FILTER)}
      />
      <CardsStyle flags={flags} filter={filter} sections={base.groups} />
    </>
  );
}
