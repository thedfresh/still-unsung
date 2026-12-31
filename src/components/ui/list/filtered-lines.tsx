"use client";

import { useCallback, useMemo } from "react";
import { useAddressFilter } from "@/components/ui/show/address-filter";
import { FilterRow } from "@/components/ui/show/filter-row";
import { listFilterHref, type FilterBar, type LinkFilters } from "@/lib/shows/link-filters";
import { barQuery } from "@/lib/shows/record-bars";
import { browserFilterOf, unpackFlags, type BrowserFilter, type CardSection, type PackedFlags } from "@/lib/shows/show-filters";
import type { YearSpan } from "@/lib/validation/show-list";

/**
 * The filter row over a record page's shows (HSA-675, HSA-676): a place's list of dates, and the
 * "Full setlists" tab of a band or place page. The rows are the server's HTML, after the row and
 * outside it; the pills hide rows and empty years in the browser, with no request. As on Shows, the
 * filter starts from the address and the address follows it (`useAddressFilter`), so a pick, a
 * reload and Back keep it; `bar` is the page, its tab and the row's controls. A band or player, a
 * venue or a song is the server's filter (`links`): the page is then loaded with its shows only.
 */
export function FilteredLines({
  packed,
  span,
  total,
  groups,
  bar,
  links,
}: {
  packed: PackedFlags;
  span: YearSpan | null;
  /** Every show of the record, before the server's filters: the count's total. */
  total: number;
  groups: CardSection[];
  bar: FilterBar;
  links: LinkFilters;
}) {
  const hrefOf = useCallback((next: BrowserFilter) => listFilterHref(next, links, bar), [links, bar]);
  const [filter, setFilter] = useAddressFilter((_path, params) => browserFilterOf(barQuery(bar, params)), hrefOf);
  const flags = useMemo(() => unpackFlags(packed), [packed]);
  return <FilterRow scope={{ flags, span, total }} groups={groups} links={links} bar={bar} filter={filter} onFilter={setFilter} />;
}
