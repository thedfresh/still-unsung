"use client";

import { useMemo, useState } from "react";
import { CardsStyle } from "@/components/ui/show/cards-style";
import { PillBar } from "@/components/ui/show/pill-bar";
import { NO_BROWSER_FILTER, unpackFlags, type BrowserFilter, type CardSection, type PackedFlags } from "@/lib/shows/show-filters";
import type { YearSpan } from "@/lib/validation/show-list";
import type { PickOption } from "./instant-parts";

/**
 * The pill row over a record page's show rows (HSA-675): the "Full setlists" tab of a band page.
 * The rows are the server's HTML, after the row and outside it (`ShowLineList`); the pills hide rows
 * and empty years in the browser, with no request (`CardsStyle`). The filter is not kept in the
 * address: the tab's address stays the record's. A band's own page has no Band pill (`bands`).
 * `clearHref` is the tab's address.
 */
export function FilteredLines({
  packed,
  span,
  groups,
  clearHref,
  bands,
  venues,
}: {
  packed: PackedFlags;
  span: YearSpan | null;
  groups: CardSection[];
  clearHref: string;
  bands: boolean;
  /** A place's venues, for the Venue button (HSA-676). */
  venues?: PickOption[];
}) {
  const [filter, setFilter] = useState<BrowserFilter>(NO_BROWSER_FILTER);
  const flags = useMemo(() => unpackFlags(packed), [packed]);
  return (
    <>
      <PillBar scope={{ flags, span }} filter={filter} onFilter={setFilter} clearHref={clearHref} bands={bands} venues={venues} />
      <CardsStyle flags={flags} filter={filter} sections={groups} />
    </>
  );
}
