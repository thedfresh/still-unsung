import { isSungDelivery, singersOf, type SingerEntry } from "@/lib/membership/singers";
import type { LineupEntryFact, LineupPlace } from "@/lib/membership/lineup";

/** What `singersForSegment` needs about the show, read once for all its segments. */
export interface ShowSingerContext {
  /** The show's band, the show's date and the show itself. */
  place: Pick<LineupPlace, "bandId" | "isHunterBand" | "showId" | "date">;
  /** Every public lineup entry of the show: its band's, the show's, its sets' and its segments'. */
  lineup: readonly LineupEntryFact[];
}

export interface SingerFacts {
  id: number;
  setId: number;
  /** The segment's work, only when the work is public. */
  workId: number | null;
  delivery: string | null;
  workDefaultDelivery: string | null;
  /** The work's default singers, as person IDs. */
  defaultSingers: readonly number[];
  vocals: readonly SingerEntry[];
}

/**
 * The singers of one segment of a show by the one rule: vocal entries, else the work's default
 * singer in the lineup, else Hunter. A segment with no public work has no derived singer.
 *
 * The page needs only a source of `vocal` or `default`: when Hunter sang, it says nothing more. So
 * the rule runs here without Hunter's ID, and "Hunter sang" and "no one is named" read the same.
 */
export function singersForSegment(context: ShowSingerContext, segment: SingerFacts) {
  return singersOf({
    vocals: segment.vocals,
    defaultSingers: segment.workId === null ? [] : segment.defaultSingers,
    isSung: segment.workId !== null && isSungDelivery(segment.delivery ?? segment.workDefaultDelivery),
    hunterId: null,
    lineup: context.lineup,
    at: { ...context.place, setId: segment.setId, segmentId: segment.id },
  });
}
