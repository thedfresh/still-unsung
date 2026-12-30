import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, isShown } from "@/lib/data/visibility";
import type { LineupPlace } from "@/lib/membership/lineup";

/** The distinct values, without null. */
export const ids = <T>(values: readonly (T | null)[]): T[] => [...new Set(values.filter((value): value is T => value !== null))];

/** A set as the rule places it: its show, the show's date, and the band of the set or the show. */
export interface SetPlace {
  id: number;
  showId: number;
  bandId: number | null;
  isHunterBand: boolean;
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
}

/**
 * The sets by id, each with its show's date and the band the lineup rules look at: the set's own
 * band when it has one and it is public, else the show's. Two flat reads: the sets with their
 * show, then their bands.
 */
export async function readSetPlaces(db: PrismaClient, setIds: number[]): Promise<SetPlace[]> {
  const sets = await db.set.findMany({ where: { id: { in: setIds } }, select: { id: true, showId: true, bandId: true, show: { select: { bandId: true, dateYear: true, dateMonth: true, dateDay: true } } } });
  const bandIds = ids(sets.flatMap((set) => [set.bandId, set.show.bandId]));
  const bands = new Map((await db.band.findMany({ where: { id: { in: bandIds } }, select: { id: true, isHunterBand: true, ...ENTITY_FLAG } })).map((band) => [band.id, band]));
  return sets.map(({ id, showId, bandId, show }) => {
    const own = bandId === null ? undefined : bands.get(bandId);
    const band = isShown(own) ? own : show.bandId === null ? undefined : bands.get(show.bandId);
    return { id, showId, bandId: isShown(own) ? own.id : show.bandId, isHunterBand: band?.isHunterBand ?? false, dateYear: show.dateYear, dateMonth: show.dateMonth, dateDay: show.dateDay };
  });
}

/** The place of one segment of the set, for the lineup rules. */
export function placeInSet(set: SetPlace, segmentId: number): LineupPlace {
  return { bandId: set.bandId, isHunterBand: set.isHunterBand, showId: set.showId, setId: set.id, segmentId, date: set };
}
