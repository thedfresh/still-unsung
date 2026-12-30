"use client";

import { useListHeader } from "@/components/ui/list/list-hero";
import { listHref } from "@/lib/lists/address";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { useCallback, useMemo } from "react";
import { browserFilterOf, linkChips, shownIds, unpackFlags, withBrowserFilter, type BrowserFilter, type PackedFlags } from "@/lib/shows/show-filters";
import { parseShowListQuery, type ShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { useAddressFilter } from "./address-filter";
import { PillBar } from "./pill-bar";
import { ShowRows } from "./show-rows";

/** What the server sends the list: the address's query, every loaded show as a row with its facts, and the ends of the years. */
export interface FilteredShowsBase {
  query: ShowListQuery;
  rows: ShowRow[];
  /** Their facts, packed (`packFlags`). */
  flags: PackedFlags;
  span: YearSpan | null;
}

/**
 * The shows page's list (HSA-593): the pill row over every loaded show as slim rows by year. With
 * no filter, every show lists. The list follows the pills at once, in the browser
 * (`src/lib/shows/show-filters.ts`); the address, the tab's title and the tinted header follow
 * (`useAddressFilter`, `useListHeader`).
 */
export function FilteredShows({ base }: { base: FilteredShowsBase }) {
  const hrefOf = useCallback((next: BrowserFilter) => listHref(SHOWS_LIST, withBrowserFilter(base.query, next)), [base.query]);
  const [filter, setFilter] = useAddressFilter(
    (_path, params) => browserFilterOf(parseShowListQuery(params, base.span ?? undefined)),
    hrefOf,
  );
  const query = withBrowserFilter(base.query, filter);
  const flags = useMemo(() => unpackFlags(base.flags), [base.flags]);
  const shown = shownIds(flags, filter);
  // The tab's title and the tinted header follow the filter (HSA-670).
  useListHeader(flags, base.span, filter, setFilter, hrefOf);

  return (
    <div className="flex flex-col gap-4">
      <PillBar scope={{ flags, span: base.span }} filter={filter} onFilter={setFilter} chips={linkChips(query)} clearHref={SHOWS_LIST.path} />
      {shown.size > 0 && <ShowRows rows={base.rows} flags={flags} shown={shown} />}
    </div>
  );
}
