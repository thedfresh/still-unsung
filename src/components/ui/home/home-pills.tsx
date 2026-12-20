"use client";

import { useMemo, useState } from "react";
import { useGoTo } from "@/components/ui/page-address";
import { PillBar } from "@/components/ui/show/pill-bar";
import { listHref } from "@/lib/lists/address";
import { NO_BROWSER_FILTER, unpackFlags, withBrowserFilter, type BrowserFilter, type PackedFlags } from "@/lib/shows/show-filters";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";
import type { YearSpan } from "@/lib/validation/show-list";

/**
 * The pill row on the home page (HSA-595): the shared pill row (`PillBar`) under the search box,
 * with the count of all shows. A choice opens /shows with that filter set, at once: a toggle, a
 * check box or a year picker (HSA-618). It is an island on the plain public server (HSA-613),
 * where the choice is a page load.
 */
export function HomePills({ packed, span }: { packed: PackedFlags; span: YearSpan | null }) {
  const scope = useMemo(() => ({ flags: unpackFlags(packed), span }), [packed, span]);
  const goTo = useGoTo();
  const [filter, setFilter] = useState<BrowserFilter>(NO_BROWSER_FILTER);
  return (
    <PillBar
      scope={scope}
      filter={filter}
      clearHref="/"
      onFilter={(next) => {
        setFilter(next);
        goTo(listHref(SHOWS_LIST, withBrowserFilter(PLAIN_SHOW_LIST, next)));
      }}
    />
  );
}
