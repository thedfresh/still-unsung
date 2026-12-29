"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { PublicPerformance } from "@/lib/data/public/work-types";
import { PERFORMANCES_TITLE, PERFORMANCE_COLUMNS, SIDE_WORDS, gapCellText, mutedRowLabel } from "@/lib/data/wording";
import { showColumns, sortTableRows, type SortColumns } from "@/components/ui/list/sort-rows";
import { ShowBandCell, ShowDateCell } from "@/components/ui/list/show-date";
import { SortTable, type SortColumn, type SortRow } from "@/components/ui/list/sort-table";
import { PlaceLineLink } from "@/components/ui/list/venue-line";
import { TITLE_LINK } from "@/components/ui/styles";
import { setOf, shownPerformanceKeys } from "./performance-columns";

/** The song next to a performance: a link to its page when it has one, else its title, else a dash. */
function Side({ side }: { side: PublicPerformance["before"] }) {
  if (!side) return "—";
  return side.href ? (
    <Link href={side.href} className={TITLE_LINK}>
      {side.title}
    </Link>
  ) : (
    side.title
  );
}

/**
 * The columns: every one sorts (HSA-557). The keys "date", "band" and "gap" are the sorts of the
 * old server sort, so an old `?sort=gap&dir=desc` address keeps its sort. A number sorts high first.
 */
const COLUMNS: SortColumn[] = [
  { key: "date", label: PERFORMANCE_COLUMNS.date, className: "whitespace-nowrap", firstDir: "asc", phone: "name" },
  { key: "venue", label: PERFORMANCE_COLUMNS.venue, firstDir: "asc", phone: "line" },
  { key: "band", label: PERFORMANCE_COLUMNS.band, firstDir: "asc", phone: "count" },
  { key: "set", label: PERFORMANCE_COLUMNS.set, firstDir: "asc", phone: "hidden" },
  { key: "before", label: PERFORMANCE_COLUMNS.before, firstDir: "asc", phone: "hidden" },
  { key: "after", label: PERFORMANCE_COLUMNS.after, firstDir: "asc", phone: "hidden" },
  { key: "gap", label: PERFORMANCE_COLUMNS.gap, align: "end", firstDir: "desc", phone: "hidden" },
];

/** The table's own order: the show order, oldest first. */
const DEFAULTS = { sort: "date", dir: "asc" } as const;

/** What a muted row was, in a small label by its date. The type of a show that does not count is after the band, so the label does not say it again. */
function labelOf(row: PublicPerformance): string | null {
  return row.showKind ? null : mutedRowLabel(row);
}

/** The last line of a row on a phone: "Encore · after Ariel". Null with no set and no song before. */
function phoneLineOf(row: PublicPerformance): string | null {
  return [setOf(row), row.before && `${SIDE_WORDS.after} ${row.before.title}`].filter(Boolean).join(" · ") || null;
}

/** One performance as the cells of a table row. */
function cellsOf(row: PublicPerformance) {
  return {
    date: <ShowDateCell show={row.show} hasRecording={row.hasRecording} label={labelOf(row)} />,
    venue: <PlaceLineLink line={row.show.placeLine} certainty={row.show.placeCertainty} />,
    band: <ShowBandCell band={row.band} kind={row.showKind} />,
    set: setOf(row) ?? "—",
    before: <Side side={row.before} />,
    after: <Side side={row.after} />,
    gap: gapCellText(row.gap),
  };
}

/**
 * The rows of the table, in the show order, with what each column sorts by: the date by the show
 * order, a number as it is, a text in the name order. A row with nothing in a column sorts last.
 */
export function performanceRows(rows: readonly PublicPerformance[]): SortRow[] {
  const columns: SortColumns<PublicPerformance> = {
    ...showColumns((row) => row.band?.name ?? null, (row) => row.show.placeLine),
    set: (row) => setOf(row),
    before: (row) => row.before?.title ?? null,
    after: (row) => row.after?.title ?? null,
    gap: (row) => row.gap,
  };
  return sortTableRows(rows, columns, (row) => ({ key: `${row.show.id}-${row.segmentId}`, cells: cellsOf(row), muted: row.kind !== "played", band: row.showBand, phoneLine: phoneLineOf(row) }));
}

/**
 * The song page's performances table (HSA-557), from the performances themselves: its props are
 * plain data, so the plain public server sends it as an island (HSA-609) and the browser draws
 * the cells again when it sorts. Every column sorts in the page (`SortTable`); a column with no
 * value in any row is left out (`shownPerformanceKeys`). `anchor` is the id
 * of the section the no-script sort form comes back to: the server gives it, because a value that a
 * client module exports reaches a server module of Next.js as a client reference, not as the value.
 */
export function PerformanceTable({ rows, anchor }: { rows: readonly PublicPerformance[]; anchor: string }) {
  // Built once: a sort draws the same rows in another order.
  const tableRows = useMemo(() => performanceRows(rows), [rows]);
  // A column with no value in any row is left out (HSA-664).
  const columns = useMemo(() => {
    const shown = new Set<string>(shownPerformanceKeys(rows));
    return COLUMNS.filter((column) => shown.has(column.key));
  }, [rows]);
  return <SortTable caption={PERFORMANCES_TITLE} columns={columns} defaults={DEFAULTS} anchor={anchor} rows={tableRows} />;
}
