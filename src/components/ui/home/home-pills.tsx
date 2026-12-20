"use client";

import { useMemo, useState } from "react";
import { useGoTo } from "@/components/ui/page-address";
import { PillBar } from "@/components/ui/show/pill-bar";
import { listHref } from "@/lib/lists/address";
import { NO_BROWSER_FILTER, sameFilter, unpackFlags, withBrowserFilter, type BrowserFilter, type PackedFlags } from "@/lib/shows/show-filters";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";
import type { YearSpan } from "@/lib/validation/show-list";

/**
 * The pill row on the home page (HSA-595): the shared pill row (`PillBar`) under the search box,
 * with the count of all shows. A choice opens /shows with that filter set: a toggle or a check
 * box at once, the years when Done closes the panel (a slider drag would else leave the page).
 * It is an island on the plain public server (HSA-613), where the choice is a page load.
 */
export function HomePills({ packed, span }: { packed: PackedFlags; span: YearSpan | null }) {
  const scope = useMemo(() => ({ flags: unpackFlags(packed), span }), [packed, span]);
  const goTo = useGoTo();
  const [filter, setFilter] = useState<BrowserFilter>(NO_BROWSER_FILTER);
  const go = (next: BrowserFilter) => goTo(listHref(SHOWS_LIST, withBrowserFilter(PLAIN_SHOW_LIST, next)));
  return (
    <PillBar
      scope={scope}
      filter={filter}
      clearHref="/"
      onFilter={(next) => {
        setFilter(next);
        if (next.years === filter.years) go(next);
      }}
      onDone={() => {
        if (!sameFilter(filter, NO_BROWSER_FILTER)) go(filter);
      }}
    />
  );
}
