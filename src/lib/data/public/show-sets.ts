import { bandOfSet, setLabelOf } from "@/lib/data/labels";
import { flatRows, structureBySet, type SegmentParts } from "@/lib/data/setlist";
import { isShown, publicName, type Shown } from "@/lib/data/visibility";
import type { BandOf } from "@/lib/membership/members";
import { buildLineup, singersOfShow, type ShowLineup } from "./show-more";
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

/** The band IDs whose members the lineup needs: the show's and its sets' own public bands. */
export function lineupBandIds(show: Pick<SetsShow, "band">, sets: readonly PublicSetRow[]): number[] {
  const ids = [show.band, ...sets.map((set) => set.band)].flatMap((band) => (isShown(band) ? [band.id] : []));
  return [...new Set(ids)];
}

/** The show's sets, in order, with their segments, and who played (`buildLineup`). */
export function buildShowSets(show: SetsShow, rows: SetsRows): { sets: PublicSet[]; lineup: ShowLineup } {
  const { showBand, setBands } = setBandsOf(show, rows.sets);
  const lineup = buildLineup(rows.lineupRows, show.date, showBand, setBands);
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
