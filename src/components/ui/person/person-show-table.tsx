"use client";

import { useMemo } from "react";
import type { PublicPersonShow } from "@/lib/data/public/band-types";
import { PERSON_SHOW_COLUMNS, instrumentsText } from "@/lib/data/wording";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowDateKind } from "@/components/ui/list/show-date";
import { showColumns, sortTableRows, type SortColumns } from "@/components/ui/list/sort-rows";
import { SortTable, type SortColumn, type SortRow } from "@/components/ui/list/sort-table";
import { VenueLine } from "@/components/ui/list/venue-line";
import { PerformerRole } from "@/components/ui/performer-role";

/** The columns: every one sorts (HSA-557). */
const COLUMNS: SortColumn[] = [
  { key: "date", label: PERSON_SHOW_COLUMNS.date, className: "whitespace-nowrap", firstDir: "asc" },
  { key: "band", label: PERSON_SHOW_COLUMNS.band, firstDir: "asc" },
  { key: "venue", label: PERSON_SHOW_COLUMNS.venue, firstDir: "asc" },
  { key: "role", label: PERSON_SHOW_COLUMNS.role, firstDir: "asc" },
  { key: "instruments", label: PERSON_SHOW_COLUMNS.instruments, firstDir: "asc" },
];

/** The table's own order: the show order, oldest first. */
const DEFAULTS = { sort: "date", dir: "asc" } as const;

/** One appearance as the cells of a table row. */
function showCells(row: PublicPersonShow) {
  return {
    date: <ShowDateKind show={row.show} kind={row.kind} />,
    band: row.band ? <RecordName kind="Band" name={row.band.name} slug={row.band.slug} small /> : "",
    venue: <VenueLine line={row.show.placeLine} certainty={row.show.placeCertainty} />,
    role: <PerformerRole role={row.role} certainty={row.certainty} capital />,
    instruments: instrumentsText(row.instruments),
  };
}

/** The rows of the shows table, in the show order, with what each column sorts by (`sortValues`). */
export function personShowRows(rows: readonly PublicPersonShow[]): SortRow[] {
  const columns: SortColumns<PublicPersonShow> = {
    ...showColumns((row) => row.band?.name ?? null, (row) => row.show.placeLine),
    role: (row) => row.role,
    instruments: (row) => instrumentsText(row.instruments),
  };
  return sortTableRows(rows, columns, (row) => ({ key: String(row.show.id), cells: showCells(row), band: row.showBand }));
}

export interface PersonShowTableProps {
  /** The person's appearances, in the show order. */
  rows: readonly PublicPersonShow[];
  caption: string;
  /** The id of the section the no-script sort form comes back to (see `PerformanceTable`). */
  anchor: string;
}

/**
 * The person page's shows table (round 3, HSA-388), from the appearances themselves: its props are
 * plain data, so the plain public server sends it as an island (HSA-611) and the browser draws the
 * cells again when it sorts. Every column sorts in the page (`SortTable`, HSA-557). It has no
 * setlists: the songs sung at each show stay on the show pages (HSA-615).
 */
export function PersonShowTable({ rows, caption, anchor }: PersonShowTableProps) {
  // Built once: a sort draws the same rows in another order.
  const tableRows = useMemo(() => personShowRows(rows), [rows]);
  return <SortTable caption={caption} columns={COLUMNS} defaults={DEFAULTS} anchor={anchor} rows={tableRows} />;
}
