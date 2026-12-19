"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PillBar, type PillScope } from "@/components/ui/show/pill-bar";
import { listHref } from "@/lib/lists/address";
import { NO_BROWSER_FILTER, sameFilter, withBrowserFilter, type BrowserFilter } from "@/lib/shows/show-filters";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";

/**
 * The pill row on the home page (HSA-595): the shared pill row (`PillBar`) under the search box,
 * with the count of all shows. A choice opens /shows with that filter set: a toggle or a check
 * box at once, the years when Done closes the panel (a slider drag would else leave the page).
 */
export function HomePills({ scope }: { scope: PillScope }) {
  const router = useRouter();
  const [filter, setFilter] = useState<BrowserFilter>(NO_BROWSER_FILTER);
  const go = (next: BrowserFilter) => router.push(listHref(SHOWS_LIST, withBrowserFilter(PLAIN_SHOW_LIST, next)));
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
