"use client";

import { useMemo } from "react";
import type { PublicShowLine } from "@/lib/data/public/card-types";
import { PLACE_SHOW_COLUMNS } from "@/lib/data/wording";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowDateKind } from "@/components/ui/list/show-date";
import { showColumns, sortTableRows } from "@/components/ui/list/sort-rows";
import { SortTable, type SortColumn, type SortRow } from "@/components/ui/list/sort-table";
import { VenueLine } from "@/components/ui/list/venue-line";

/** One show as the cells of the place's table: the date, the band, and the venue line. */
function cellsOf(card: PublicShowLine, slug: string) {
  return {
    date: <ShowDateKind show={card} kind={card.kind} />,
    band: card.band ? <RecordName kind="Band" name={card.band.name} slug={card.band.slug} small /> : "—",
    venue: <VenueLine line={card.placeLine} certainty={card.placeCertainty} currentSlug={slug} />,
  };
}

/** The table's own order: the show order, oldest first. */
const DEFAULTS = { sort: "date", dir: "asc" } as const;

/** The rows of the shows table, in the show order, with what each column sorts by (`sortValues`). */
export function placeShowRows(cards: readonly PublicShowLine[], slug: string): SortRow[] {
  const columns = showColumns<PublicShowLine>((card) => card.band?.name ?? null, (card) => card.placeLine);
  return sortTableRows(cards, columns, (card) => ({ key: String(card.id), cells: cellsOf(card, slug), band: card.band }));
}

/** The columns: the venue only on a page above a venue (a town, a region), where the shows differ in it. */
function columnsOf(venueColumn: boolean): SortColumn[] {
  return [
    { key: "date", label: PLACE_SHOW_COLUMNS.date, className: "whitespace-nowrap", firstDir: "asc" },
    { key: "band", label: PLACE_SHOW_COLUMNS.band, firstDir: "asc" },
    ...(venueColumn ? [{ key: "venue", label: PLACE_SHOW_COLUMNS.venue, firstDir: "asc" as const }] : []),
  ];
}

export interface PlaceShowTableProps {
  /** The shows at the place and inside it, in the show order. */
  rows: readonly PublicShowLine[];
  /** The place's slug: its own part of a venue line is not a link. */
  slug: string;
  caption: string;
  venueColumn: boolean;
  /** The id of the section the no-script sort form comes back to (see `PerformanceTable`). */
  anchor: string;
}

/**
 * The place page's shows table (HSA-557), from the show lines themselves: its props are plain data,
 * so the plain public server sends it as an island (HSA-610) and the browser draws the cells again
 * when it sorts. Every column sorts in the page (`SortTable`).
 */
export function PlaceShowTable({ rows, slug, caption, venueColumn, anchor }: PlaceShowTableProps) {
  // Built once: a sort draws the same rows in another order.
  const tableRows = useMemo(() => placeShowRows(rows, slug), [rows, slug]);
  const columns = useMemo(() => columnsOf(venueColumn), [venueColumn]);
  return <SortTable caption={caption} columns={columns} defaults={DEFAULTS} anchor={anchor} rows={tableRows} />;
}
