import type { Prisma } from "@/generated/prisma/client";
import { dateAndTimeKey, type DateAndTime } from "../order/show-order.ts";
import { isoDateText } from "../wording/dates.ts";

/**
 * The rules of a show's time (data-model item 95 as amended; architecture 3.2, save rule 5). The
 * save, the agent's changes and the legacy import all use them. No `@/` import at run time,
 * because the import runs under Node.
 *
 * - A label has a default time, stored as "possible": it sorts the show, and no page shows it.
 * - Two shows on one date with the same time, or with no time, each need an order on the date,
 *   and the orders differ. Shows on one date with different times need no order.
 */

/** The default time of each label, in minutes after midnight. 24:00 belongs to its own date. */
const DEFAULT_MINUTES: Record<string, number> = { afternoon: 14 * 60, early: 20 * 60, late: 22 * 60, midnight: 24 * 60 };

/** The default time of a label, in minutes after midnight, or null for a label with none. Case and edge spaces do not count. */
export function defaultMinutes(label: string | null): number | null {
  return DEFAULT_MINUTES[(label ?? "").trim().toLowerCase()] ?? null;
}

/** The fields the order rule reads. */
export interface TieShow extends DateAndTime {
  id: number;
  orderOnDate: number | null;
}

const TIE_SELECT = { id: true, dateYear: true, dateMonth: true, dateDay: true, scheduledTime: true, orderOnDate: true } as const;

/** The groups of shows that tie on date and time with no distinct orders. Pure: no database. */
export function orderTies(shows: readonly TieShow[]): TieShow[][] {
  const groups = new Map<string, TieShow[]>();
  for (const show of shows) {
    const key = dateAndTimeKey(show);
    if (key !== null) groups.set(key, [...(groups.get(key) ?? []), show]);
  }
  return [...groups.values()].filter((group) => {
    if (group.length < 2) return false;
    const orders = group.map((show) => show.orderOnDate);
    return orders.some((order) => order === null) || new Set(orders).size < group.length;
  });
}

/** The words for one tie: what is wrong and what to do. */
function tieMessage(group: readonly TieShow[]): string {
  const ids = group.map((show) => show.id).sort((a, b) => a - b);
  const time = group[0].scheduledTime === null ? "have no time" : "share a time";
  return `Shows ${ids.join(", ")} on ${isoDateText(group[0])} ${time}: give each one a different order on the date.`;
}

type ShowReader = { show: { findMany(args: { where: Prisma.ShowWhereInput; select: typeof TIE_SELECT }): Promise<TieShow[]> } };

/**
 * The ties that the shows `showIds` are part of, as messages; empty when there is none. "all"
 * checks every show (the import). At most two queries: the shows, then every show on their dates.
 */
export async function findOrderTies(db: ShowReader, showIds: readonly number[] | "all"): Promise<string[]> {
  let shows: TieShow[];
  if (showIds === "all") {
    shows = await db.show.findMany({ where: {}, select: TIE_SELECT });
  } else {
    if (showIds.length === 0) return [];
    const touched = await db.show.findMany({ where: { id: { in: [...showIds] } }, select: TIE_SELECT });
    const dated = touched.filter((show) => dateAndTimeKey(show) !== null);
    if (dated.length === 0) return [];
    shows = await db.show.findMany({
      where: { OR: dated.map((show) => ({ dateYear: show.dateYear, dateMonth: show.dateMonth, dateDay: show.dateDay })) },
      select: TIE_SELECT,
    });
  }
  const wanted = showIds === "all" ? null : new Set(showIds);
  return orderTies(shows)
    .filter((group) => wanted === null || group.some((show) => wanted.has(show.id)))
    .map(tieMessage);
}
