"use client";

import { useMemo } from "react";
import { listHref } from "@/lib/lists/address";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";
import { browserFilterOf, unpackFlags, withBrowserFilter, type CardSection, type PackedFlags } from "@/lib/shows/show-filters";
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
 * The pill row of the plain public server's shows page (HSA-608), over every listed show's full
 * card. The cards are the server's HTML, after the row and outside it (HSA-606). Every pill (Years
 * too) hides cards and empty years in the browser, with no request: the year page's rule
 * (`CardsStyle`). The count changes at once; the cards follow a frame later (HSA-618). The address
 * follows (`useAddressFilter`), so a reload keeps the filter.
 */
export function FilteredCards({ base }: { base: FilteredCardsBase }) {
  const [filter, setFilter] = useAddressFilter(
    (params) => browserFilterOf(parseShowListQuery(params, base.span ?? undefined)),
    (next) => listHref(SHOWS_LIST, withBrowserFilter(PLAIN_SHOW_LIST, next)),
  );
  const flags = useMemo(() => unpackFlags(base.flags), [base.flags]);
  return (
    <>
      <PillBar scope={{ flags, span: base.span }} filter={filter} onFilter={setFilter} clearHref={SHOWS_LIST.path} />
      <CardsStyle flags={flags} filter={filter} sections={base.groups} />
    </>
  );
}
