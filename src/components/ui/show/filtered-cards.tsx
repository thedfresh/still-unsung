"use client";

import { useEffect, useMemo } from "react";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { listFilterHref, listFilterOf, listTitle, unpackFlags, type CardSection, type PackedFlags } from "@/lib/shows/show-filters";
import { parseShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { useAddressFilter } from "./address-filter";
import { CardsStyle } from "./cards-style";
import { PillBar } from "./pill-bar";

/** What the server sends the plain shows page's pill row (HSA-608). */
export interface FilteredCardsBase {
  /** The facts of every show on the page, packed (`packFlags`). */
  flags: PackedFlags;
  span: YearSpan | null;
  /** The cards' sections (the years) and the shows in each, so a year with no card shown hides too. */
  groups: CardSection[];
}

/**
 * The pill row of the show list (HSA-608, HSA-631), over every listed show's full card, at
 * `/shows` and at each date address (`/shows/1978`, `/shows/1978-05`, `/shows/1977-1979`). The
 * cards are the server's HTML, after the row and outside it (HSA-606). Every pill, the ‹ › steps
 * and a bar of the year chart hide cards and empty years in the browser, with no request
 * (`CardsStyle`). The filter starts from the address (`listFilterOf`: the path's period, then the
 * query), and the address follows it (`listFilterHref`), so a reload keeps the filter. The count
 * changes at once; the cards follow a frame later (HSA-618).
 */
export function FilteredCards({ base }: { base: FilteredCardsBase }) {
  const [filter, setFilter] = useAddressFilter((path, params) => listFilterOf(path, parseShowListQuery(params, base.span ?? undefined)), listFilterHref);
  const flags = useMemo(() => unpackFlags(base.flags), [base.flags]);
  // The page's title follows the date span with the address (`listTitle`, as the server's head).
  const title = listTitle(filter.dates);
  useEffect(() => void (document.title = title), [title]);
  return (
    <>
      <PillBar scope={{ flags, span: base.span }} filter={filter} onFilter={setFilter} clearHref={SHOWS_LIST.path} hrefOf={listFilterHref} />
      <CardsStyle flags={flags} filter={filter} sections={base.groups} />
    </>
  );
}
