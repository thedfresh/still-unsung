import { bandOfSet, setLabelOf } from "@/lib/data/labels";
import { flatRows, structureBySet, type SegmentParts } from "@/lib/data/setlist";
import { isShown, publicName, type Shown } from "@/lib/data/visibility";
import type { BandOf } from "@/lib/membership/members";
import { buildLineup, singersOfShow, type LineupOptions, type ShowLineup } from "./show-more";
import type { LineupRow } from "./show-more-queries";
import type { PublicSegmentRow, PublicSetRow, SegmentStructureRow } from "./show-queries";
import type { PublicDateParts, PublicNote, PublicSet } from "./show-types";

/**
 * The public sets of one show, built by the show page's rules. The show page and the show cards
 * (HSA-585) share it, so a card's setlist and notes are the Complete view's. Pure: the caller
 * reads the rows.
 */

type BandRow = { id: number; name: string; isHunterBand: boolean } & Shown;

/** The show's own fields the sets are built from. */
export interface SetsShow {
  id: number;
  date: PublicDateParts;
  /** The show's band row, with its flag; a band that is not public counts as none. */
  band: BandRow | null;
}

/** The rows of one show's sets. The maps may hold other shows' rows too; the lists hold this show's only. */
export interface SetsRows {
  sets: readonly PublicSetRow[];
  /** The structure rows of this show's sets. */
  structure: readonly SegmentStructureRow[];
  /** This show's public segments. */
  segments: readonly PublicSegmentRow[];
  /** The public segments by ID. */
  details: Map<number, PublicSegmentRow>;
  /** The public notes by record ID: the segments' (and the sets', when the page shows them). */
  notes: Map<number, PublicNote[]>;
  /** The public lineup entries of the show: its band's, its own, its sets' and its segments'. */
  lineupRows: LineupRow[];
  counted: SegmentParts["counted"];
  satOut: { sets: ReadonlySet<number>; segments: ReadonlySet<number> };
}

/** The band each set takes its members from: its own public band, else the show's. */
function setBandsOf(show: SetsShow, sets: readonly PublicSetRow[]): { showBand: BandOf; setBands: Map<number, BandOf> } {
  const shown = isShown(show.band) ? show.band : null;
  const showBand: BandOf = { bandId: shown?.id ?? null, isHunterBand: shown?.isHunterBand ?? false };
  const setBands = new Map(
    sets.map((set) => {
      const band = bandOfSet<BandRow>(set.band, shown);
      return [set.id, band ? { bandId: band.id, isHunterBand: band.isHunterBand } : showBand];
    }),
  );
  return { showBand, setBands };
}

/** The shows with their labels, in the order of the IDs. A show with no row or no label (not public) drops out. */
export function inOrder<R extends { id: number }, L>(ids: readonly number[], rows: readonly R[], labels: Map<number, L>): { row: R; label: L }[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    const label = labels.get(id);
    return row && label ? [{ row, label }] : [];
  });
}

/** Items into lists by a key; an item with a null key is left out. */
export function byKey<T>(items: readonly T[], key: (item: T) => number | null): Map<number, T[]> {
  const out = new Map<number, T[]>();
  for (const item of items) {
    const at = key(item);
    if (at === null) continue;
    const list = out.get(at);
    if (list) list.push(item);
    else out.set(at, [item]);
  }
  return out;
}

/**
 * The lineup rows of each show of a list (the show cards): its bands' members, and its own, its
 * sets' and its segments' entries, each once, in entry order.
 */
export function lineupByShow(rows: LineupRow[], showOfSet: ReadonlyMap<number, number>, showOfSegment: ReadonlyMap<number, number>) {
  // No entry at all: no show needs a lookup (HSA-630).
  if (rows.length === 0) return (): LineupRow[] => [];
  const byBand = byKey(rows, (row) => row.bandId);
  const own = byKey(rows, (row) => row.showId ?? (row.setId !== null ? (showOfSet.get(row.setId) ?? null) : row.segmentId !== null ? (showOfSegment.get(row.segmentId) ?? null) : null));
  return (showId: number, bandIds: number[]): LineupRow[] => {
    const all = [...bandIds.flatMap((id) => byBand.get(id) ?? []), ...(own.get(showId) ?? [])];
    return [...new Map(all.map((row) => [row.id, row])).values()].sort((a, b) => a.id - b.id);
  };
}

/** The band IDs whose members the lineup needs: the show's and its sets' own public bands. */
export function lineupBandIds(show: Pick<SetsShow, "band">, sets: readonly PublicSetRow[]): number[] {
  const ids = [show.band, ...sets.map((set) => set.band)].flatMap((band) => (isShown(band) ? [band.id] : []));
  return [...new Set(ids)];
}

/**
 * The show's sets, in order, with their segments, and who played (`buildLineup`). A show card
 * passes `{ showLines: false }`: it draws the sets' and the segments' lineup, never the show's.
 */
export function buildShowSets(show: SetsShow, rows: SetsRows, options: LineupOptions = {}): { sets: PublicSet[]; lineup: ShowLineup } {
  const { showBand, setBands } = setBandsOf(show, rows.sets);
  const lineup = buildLineup(rows.lineupRows, show.date, showBand, setBands, options);
  const structureOf = structureBySet(rows.structure);
  const singers = singersOfShow([...rows.segments], rows.lineupRows, { place: { showId: show.id, date: show.date }, setBands });
  const parts: SegmentParts = { details: rows.details, notes: rows.notes, lineup: lineup.bySegment, singers, counted: rows.counted, satOut: rows.satOut.segments };
  const showBandName = publicName(show.band);
  const sets = rows.sets.map((set): PublicSet => {
    const bandName = publicName(set.band);
    return {
      id: set.id,
      label: setLabelOf(set.setType),
      band: bandName && bandName !== showBandName ? bandName : null,
      lineup: lineup.bySet.get(set.id) ?? [],
      hunterSatOut: rows.satOut.sets.has(set.id),
      notes: rows.notes.get(set.id) ?? [],
      incompleteReason: set.incompleteReason?.name ?? null,
      segments: flatRows(structureOf.get(set.id) ?? [], parts),
    };
  });
  return { sets, lineup };
}
