import type { PrismaClient } from "@/generated/prisma/client";
import { showIndex, type ShowIndex } from "@/lib/data/order";
import { listedShowFacts } from "./shows";

/** Some shows in short: how many, the first and the last, and the place of each in the show order (for a sort). */
export interface RecordSpan {
  shows: number;
  first: number;
  last: number;
  firstAt: number;
  lastAt: number;
}

/** The span of these shows; null for none. */
export function recordSpan(index: ShowIndex, ids: Iterable<number>): RecordSpan | null {
  const inOrder = index.sort([...ids], (id) => id);
  const [first, last] = [inOrder[0], inOrder.at(-1)];
  if (first === undefined || last === undefined) return null;
  return { shows: inOrder.length, first, last, firstAt: index.positionOf(first) ?? 0, lastAt: index.positionOf(last) ?? 0 };
}

/**
 * The listed shows of every band in short, by the band's ID: the shows billed as the band, as its
 * own page counts them (`bandListedShows`). One query and the show index, for any number of bands.
 */
export async function bandSpans(db: PrismaClient): Promise<Map<number, RecordSpan>> {
  const [index, facts] = await Promise.all([showIndex(db), listedShowFacts(db)]);
  const showsOf = new Map<number, number[]>();
  for (const { id, bandId } of facts) if (bandId !== null) showsOf.set(bandId, [...(showsOf.get(bandId) ?? []), id]);
  return new Map([...showsOf].flatMap(([bandId, ids]) => {
    const span = recordSpan(index, ids);
    return span ? [[bandId, span] as const] : [];
  }));
}
