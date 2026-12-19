"use client";

import { useMemo, useState } from "react";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { NO_BROWSER_FILTER, shownIds, unpackFlags, type BrowserFilter, type PackedFlags } from "@/lib/shows/show-filters";
import type { YearSpan } from "@/lib/validation/show-list";
import { PillBar } from "./pill-bar";
import { ShowRows } from "./show-rows";

/**
 * The shows a page found (HSA-597): the shared pill row over slim rows by year. The rows narrow
 * at once, in the browser, with the count ("N of M shows"). The filter is not kept in the address:
 * a search address stays the search text.
 */
export function FoundShows({ rows, packed, span }: { rows: ShowRow[]; packed: PackedFlags; span: YearSpan | null }) {
  const [filter, setFilter] = useState<BrowserFilter>(NO_BROWSER_FILTER);
  const flags = useMemo(() => unpackFlags(packed), [packed]);
  const shown = shownIds(flags, filter);
  return (
    <div className="flex flex-col gap-4">
      <PillBar scope={{ flags, span }} filter={filter} onFilter={setFilter} clearHref="/search" />
      {shown.size > 0 && <ShowRows rows={rows} flags={flags} shown={shown} />}
    </div>
  );
}
