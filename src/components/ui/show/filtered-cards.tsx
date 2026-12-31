"use client";

import { useCallback, useMemo } from "react";
import { useListHeader } from "@/components/ui/list/list-hero";
import { linkPills, listFilterHref, songMarkStyle, unknownLines, type LinkFilters } from "@/lib/shows/link-filters";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { listFilterOf, shownIds, unpackFlags, type BrowserFilter, type CardSection, type PackedFlags } from "@/lib/shows/show-filters";
import { parseShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { useAddressFilter } from "./address-filter";
import { CardsStyle, PageStyle } from "./cards-style";
import { PillBar } from "./pill-bar";

/** What the server sends the plain shows page's pill row (HSA-608). */
export interface FilteredCardsBase {
  /** The facts of every show on the page, packed (`packFlags`). */
  flags: PackedFlags;
  span: YearSpan | null;
  /** The cards' sections (the years) and the shows in each, so a year with no card shown hides too. */
  groups: CardSection[];
  /** Every show the list may hold: the count's total. */
  total: number;
  /** The filters the server applied, with their names (HSA-674): the cards are the shows they leave. */
  links: LinkFilters;
}

/**
 * The pill row of the show list (HSA-608, HSA-631), over every card the server loaded, at
 * `/shows` and at each date address (`/shows/1978`, `/shows/1978-05`, `/shows/1977-1979`). The
 * cards are the server's HTML, after the row and outside it (HSA-606). Every pill, the Dates
 * picker and the header's ‹ › steps hide cards and empty years in the browser, with no request
 * (`CardsStyle`). The filter starts from the address (`listFilterOf`: the path's period, then the
 * query), and the address follows it (`listFilterHref`), so a reload keeps the filter. The count
 * changes at once; the cards follow a frame later (HSA-618). The tab's title and the page's tinted
 * header follow the filter too (`useListHeader`). A band or player, a place or a song is the
 * server's filter (HSA-674): its pill names it, its × is a link to the list without it, and every
 * address the row writes keeps it.
 */
export function FilteredCards({ base }: { base: FilteredCardsBase }) {
  const { links } = base;
  const hrefOf = useCallback((next: BrowserFilter) => listFilterHref(next, links), [links]);
  const [filter, setFilter] = useAddressFilter((path, params) => listFilterOf(path, parseShowListQuery(params, base.span ?? undefined)), hrefOf);
  const flags = useMemo(() => unpackFlags(base.flags), [base.flags]);
  // On a phone the row's count can be out of view, so an empty list says it in the page too.
  const unknown = unknownLines(links);
  const lines = unknown.length > 0 || shownIds(flags, filter).size > 0 ? unknown : ["No show in the archive matches these filters."];
  const mark = songMarkStyle(links);
  // The tab's title and the tinted header follow the filter (HSA-670).
  useListHeader(flags, links, filter, setFilter);
  return (
    <>
      <PillBar scope={{ flags, span: base.span, total: base.total }} filter={filter} onFilter={setFilter} links={linkPills(links, filter)} clearHref={SHOWS_LIST.path} server={links} />
      {lines.map((line) => (
        <p key={line} className="text-ink">
          {line}
        </p>
      ))}
      {mark && <PageStyle css={mark} />}
      <CardsStyle flags={flags} filter={filter} sections={base.groups} />
    </>
  );
}
