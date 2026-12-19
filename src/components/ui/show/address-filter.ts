"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { SearchParams } from "@/lib/lists/query";
import type { BrowserFilter } from "@/lib/shows/show-filters";

/** The fields of an address, as the address parser reads them. */
function paramsOf(entries: Iterable<[string, string]>): SearchParams {
  const params: Record<string, string[]> = {};
  for (const [name, value] of entries) (params[name] ??= []).push(value);
  return params;
}

/** How long the address waits for the filter to settle: a slider drag writes it once, not at every year. */
const ADDRESS_DELAY_MS = 150;

/**
 * The pill row's filter, kept in the address (HSA-593, HSA-594): the shows page and the year, month
 * and day pages. The filter starts from the address (`read`), which a page restored from a cache
 * may hold apart from what the server drew. The address follows each change a moment later with
 * `history.replaceState` (`hrefOf`). The router reports each write back through `useSearchParams`,
 * perhaps late: an address the page wrote never resets the filter. Any other address (Clear, a
 * chip, the site's Shows link, Back) is a navigation: the page takes that address's filter.
 */
export function useAddressFilter(read: (params: SearchParams) => BrowserFilter, hrefOf: (filter: BrowserFilter) => string): [BrowserFilter, (next: BrowserFilter) => void] {
  const search = useSearchParams();
  const [filter, setFilter] = useState<BrowserFilter>(() => read(paramsOf(search.entries())));
  const here = new URLSearchParams(search.toString()).toString();
  const [seen, setSeen] = useState(here);
  const [written, setWritten] = useState<string[]>([]);
  if (here !== seen) {
    setSeen(here);
    const at = written.indexOf(here);
    if (at >= 0) setWritten(written.slice(at + 1));
    else {
      setWritten([]);
      setFilter(read(paramsOf(search.entries())));
    }
  }

  const href = hrefOf(filter);
  useEffect(() => {
    const wait = setTimeout(() => {
      const text = new URLSearchParams(href.split("?")[1] ?? "").toString();
      if (text === new URLSearchParams(window.location.search).toString()) return;
      setWritten((was) => [...was.slice(-9), text]);
      window.history.replaceState(window.history.state, "", href);
    }, ADDRESS_DELAY_MS);
    return () => clearTimeout(wait);
  }, [href]);

  return [filter, setFilter];
}
