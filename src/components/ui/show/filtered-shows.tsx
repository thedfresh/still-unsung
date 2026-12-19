"use client";

import { listHref } from "@/lib/lists/address";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { browserFilterOf, linkChips, shownIds, withBrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import { parseShowListQuery, type ShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { useAddressFilter } from "./address-filter";
import { PillBar } from "./pill-bar";
import { ShowRows } from "./show-rows";

/** What the server sends the list: the address's query, every loaded show as a row with its facts, and the ends of the years. */
export interface FilteredShowsBase {
  query: ShowListQuery;
  rows: ShowRow[];
  flags: ShowFlags[];
  span: YearSpan | null;
}

/**
 * The shows page's list (HSA-593): the pill row over every loaded show as slim rows by year. With
 * no filter, every show lists. The list follows the pills at once, in the browser
 * (`src/lib/shows/show-filters.ts`); the address follows (`useAddressFilter`).
 */
export function FilteredShows({ base }: { base: FilteredShowsBase }) {
  const [filter, setFilter] = useAddressFilter(
    (params) => browserFilterOf(parseShowListQuery(params, base.span ?? undefined)),
    (next) => listHref(SHOWS_LIST, withBrowserFilter(base.query, next)),
  );
  const query = withBrowserFilter(base.query, filter);
  const shown = shownIds(base.flags, filter);

  return (
    <div className="flex flex-col gap-4">
      <PillBar scope={{ flags: base.flags, span: base.span }} filter={filter} onFilter={setFilter} chips={linkChips(query)} clearHref={SHOWS_LIST.path} />
      {shown.size > 0 && <ShowRows rows={base.rows} flags={base.flags} shown={shown} />}
    </div>
  );
}
