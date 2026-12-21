"use client";

import { useEffect, useState } from "react";
import { useAddressPath, useAddressQuery } from "@/components/ui/page-address";
import { paramsOf, type SearchParams } from "@/lib/lists/query";
import type { BrowserFilter } from "@/lib/shows/show-filters";

/** How long the address waits for the filter to settle: a slider drag writes it once, not at every year. */
const ADDRESS_DELAY_MS = 150;

/** An address as one text to compare: the path, and the query in its own order. */
function addressText(path: string, query: string): string {
  const search = new URLSearchParams(query).toString();
  return search ? `${path}?${search}` : path;
}

/**
 * The pill row's filter, kept in the address (HSA-593, HSA-631): the path and the query. The
 * filter starts from the address (`read`), which a page restored from a cache may hold apart from
 * what the server drew. The address follows each change a moment later with
 * `history.replaceState` (`hrefOf`): no new history entry, so Back leaves the list. The router
 * reports each write back, perhaps late: an address the page wrote never resets the filter. Any
 * other address (Clear, a chip, the site's Shows link, Back) is a navigation: the page takes that
 * address's filter.
 */
export function useAddressFilter(read: (path: string, params: SearchParams) => BrowserFilter, hrefOf: (filter: BrowserFilter) => string): [BrowserFilter, (next: BrowserFilter) => void] {
  const search = useAddressQuery();
  const path = useAddressPath();
  const [filter, setFilter] = useState<BrowserFilter>(() => read(path, paramsOf(search.entries())));
  const here = addressText(path, search.toString());
  const [seen, setSeen] = useState(here);
  const [written, setWritten] = useState<string[]>([]);
  if (here !== seen) {
    setSeen(here);
    const at = written.indexOf(here);
    if (at >= 0) setWritten(written.slice(at + 1));
    else {
      setWritten([]);
      setFilter(read(path, paramsOf(search.entries())));
    }
  }

  const href = hrefOf(filter);
  useEffect(() => {
    const wait = setTimeout(() => {
      const [hrefPath, hrefQuery = ""] = href.split("?");
      const text = addressText(hrefPath, hrefQuery);
      if (text === addressText(window.location.pathname, window.location.search)) return;
      setWritten((was) => [...was.slice(-9), text]);
      window.history.replaceState(window.history.state, "", href);
    }, ADDRESS_DELAY_MS);
    return () => clearTimeout(wait);
  }, [href]);

  return [filter, setFilter];
}
