import type { PrismaClient } from "@/generated/prisma/client";
import { listDateText } from "@/lib/data/wording/dates";
import { datePartsOf, startKey } from "@/lib/order/date-range";

/** A date as a list shows it, and the number that sorts it. */
export interface ListDate {
  text: string;
  order: number;
}

const DATE = { dateYear: true, dateMonth: true, dateDay: true, dateEndYear: true, dateEndMonth: true, dateEndDay: true } as const;

type DateRow = Parameters<typeof listDateText>[0];

/** The list form of a date; null with no year. */
function listDate(row: DateRow): ListDate | null {
  const text = listDateText(row);
  const order = startKey(datePartsOf(row));
  return text === null || order === null ? null : { text, order };
}

/**
 * The date of each source in the admin sources list (user, 2026-12-22): its own date, else the date
 * of the earliest show it is cited on (an ad, a ticket or a poster has no date of its own). A source
 * with neither is absent. Two queries.
 */
export async function sourceListDates(db: PrismaClient, ids: readonly number[]): Promise<Map<number, ListDate>> {
  if (ids.length === 0) return new Map();
  const [sources, citations] = await Promise.all([
    db.source.findMany({ where: { id: { in: [...ids] } }, select: { id: true, ...DATE } }),
    db.citation.findMany({
      where: { sourceId: { in: [...ids] }, entity: { show: { dateYear: { not: null } } } },
      select: { sourceId: true, entity: { select: { show: { select: DATE } } } },
    }),
  ]);
  const dates = new Map<number, ListDate>();
  for (const { sourceId, entity } of citations) {
    const date = entity.show ? listDate(entity.show) : null;
    if (sourceId === null || date === null) continue;
    const first = dates.get(sourceId);
    if (!first || date.order < first.order) dates.set(sourceId, date);
  }
  for (const source of sources) {
    const own = listDate(source);
    if (own) dates.set(source.id, own);
  }
  return dates;
}
