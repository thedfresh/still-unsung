"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { listHref } from "@/lib/lists/address";
import type { SearchParams } from "@/lib/lists/query";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { SHOWS_LIST } from "@/lib/shows/show-list";
import { browserFilterOf, linkChips, shownIds, withBrowserFilter, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import { parseShowListQuery, type ShowListQuery, type YearSpan } from "@/lib/validation/show-list";
import { PillBar } from "./pill-bar";
import { ShowRows } from "./show-rows";

/** What the server sends the list: the address's query, every loaded show as a row with its facts, and the ends of the years. */
export interface FilteredShowsBase {
  query: ShowListQuery;
  rows: ShowRow[];
  flags: ShowFlags[];
  span: YearSpan | null;
}

/** The fields of an address, as the address parser reads them. */
function paramsOf(entries: Iterable<[string, string]>): SearchParams {
  const params: Record<string, string[]> = {};
  for (const [name, value] of entries) (params[name] ??= []).push(value);
  return params;
}

/** How long the address waits for the filter to settle: a slider drag writes it once, not at every year. */
const ADDRESS_DELAY_MS = 150;

/**
 * The shows page's list (HSA-593): the pill row over every loaded show as slim rows by year. With
 * no filter, every show lists. The list follows the pills at once, in the browser
 * (`src/lib/shows/show-filters.ts`); the address follows with `history.replaceState`.
 */
export function FilteredShows({ base }: { base: FilteredShowsBase }) {
  // The filter starts from the address, which a page restored from a cache may hold apart from what the server drew.
  const search = useSearchParams();
  const [filter, setFilter] = useState<BrowserFilter>(() => browserFilterOf(parseShowListQuery(paramsOf(search.entries()), base.span ?? undefined)));
  // The list writes its own address (`replaceState`), and the router reports each write back through
  // `useSearchParams`, perhaps late. An address the list wrote never resets it. Any other address (Clear,
  // a chip, the site's Shows link, Back) is a navigation: the list takes that address's filter.
  const here = new URLSearchParams(search.toString()).toString();
  const [seen, setSeen] = useState(here);
  const [written, setWritten] = useState<string[]>([]);
  if (here !== seen) {
    setSeen(here);
    const at = written.indexOf(here);
    if (at >= 0) setWritten(written.slice(at + 1));
    else {
      setWritten([]);
      setFilter(browserFilterOf(parseShowListQuery(paramsOf(search.entries()), base.span ?? undefined)));
    }
  }
  const query = withBrowserFilter(base.query, filter);
  const shown = shownIds(base.flags, filter);

  // The address follows the filter a moment later: a slider drag writes it once, not at every year.
  const href = listHref(SHOWS_LIST, query);
  useEffect(() => {
    const wait = setTimeout(() => {
      const text = new URLSearchParams(href.split("?")[1] ?? "").toString();
      if (text === new URLSearchParams(window.location.search).toString()) return;
      setWritten((was) => [...was.slice(-9), text]);
      window.history.replaceState(window.history.state, "", href);
    }, ADDRESS_DELAY_MS);
    return () => clearTimeout(wait);
  }, [href]);

  return (
    <div className="flex flex-col gap-4">
      <PillBar scope={{ flags: base.flags, span: base.span }} filter={filter} onFilter={setFilter} chips={linkChips(query)} clearHref={SHOWS_LIST.path} />
      {shown.size > 0 && <ShowRows rows={base.rows} flags={base.flags} shown={shown} />}
    </div>
  );
}
