import type { Prisma } from "@/generated/prisma/client";
import { compareShows, SHOW_ORDER_SELECT, type ShowOrderKey } from "../order/show-order.ts";
import { shortDate } from "../wording/dates.ts";
import { rowPlaceWording } from "../wording/joined.ts";

/**
 * HSA-367: a setlist row (a segment) named for a refusal, so the reader finds it in the show
 * editor: "1981-03-14 · Test Band · Test Song", or with its place, "1981-03-14 · Test Band ·
 * set 1, row 2". The band is the set's band, else the show's. The row number counts the set's
 * segments in their stored order. Relative imports only: the save rules run it under Node too.
 */

/** What a row line says about one row. */
export interface RowFacts {
  segmentId: number;
  show: ShowOrderKey & { dateAsWritten: string | null };
  band: string | null;
  setPosition: number;
  row: number;
  /** The work's title; null for talk or an unknown song. */
  song: string | null;
}

/** How a row line names the row: by its song, or by its set and row. */
export type RowLineKind = "song" | "place";

/** One row in words: the show date, the band, then the song or the set and row. */
export function rowLine(facts: RowFacts, kind: RowLineKind): string {
  const last = kind === "song" ? (facts.song ?? "[spoken]") : rowPlaceWording(facts.setPosition, facts.row);
  return [shortDate(facts.show), facts.band, last].filter((part) => part !== null).join(" · ");
}

/** The rows in the one show order, then by set and row. */
export function compareRows(a: RowFacts, b: RowFacts): number {
  return compareShows(a.show, b.show) || a.setPosition - b.setPosition || a.row - b.row;
}

/** The facts of each segment, in the order of `compareRows`. Two queries, whatever the number. */
export async function rowFactsOf(db: Prisma.TransactionClient, segmentIds: readonly number[]): Promise<RowFacts[]> {
  if (segmentIds.length === 0) return [];
  const segments = await db.segment.findMany({
    where: { id: { in: [...new Set(segmentIds)] } },
    select: {
      id: true,
      setId: true,
      work: { select: { title: true } },
      set: { select: { position: true, band: { select: { name: true } }, show: { select: { ...SHOW_ORDER_SELECT, dateAsWritten: true, band: { select: { name: true } } } } } },
    },
  });
  // The database sorts the keys as bytes (collation "C"), as the setlist does.
  const inSets = await db.segment.findMany({ where: { setId: { in: [...new Set(segments.map((s) => s.setId))] } }, orderBy: [{ setId: "asc" }, { sortKey: "asc" }], select: { id: true, setId: true } });
  const rowOf = new Map<number, number>();
  const counts = new Map<number, number>();
  for (const row of inSets) {
    const n = (counts.get(row.setId) ?? 0) + 1;
    counts.set(row.setId, n);
    rowOf.set(row.id, n);
  }
  return segments
    .map((s): RowFacts => {
      const { band: showBand, ...show } = s.set.show;
      return { segmentId: s.id, show, band: s.set.band?.name ?? showBand?.name ?? null, setPosition: s.set.position, row: rowOf.get(s.id) ?? 0, song: s.work?.title ?? null };
    })
    .sort(compareRows);
}

/** Each segment as a row line, in the order of `compareRows`. */
export async function rowLinesOf(db: Prisma.TransactionClient, segmentIds: readonly number[], kind: RowLineKind): Promise<string[]> {
  return (await rowFactsOf(db, segmentIds)).map((facts) => rowLine(facts, kind));
}

/** Each segment's row line by place ("1981-03-14 · Test Band · set 1, row 2"), by segment ID. */
export async function placeLinesOf(db: Prisma.TransactionClient, segmentIds: readonly number[]): Promise<Map<number, string>> {
  return new Map((await rowFactsOf(db, segmentIds)).map((facts) => [facts.segmentId, rowLine(facts, "place")]));
}
