import type { Prisma } from "@/generated/prisma/client";
import { dateAndTimeKey, type DateAndTime } from "../order/show-order.ts";
import { isoDateText } from "../wording/dates.ts";

/**
 * The rules of a show's time (data-model item 95 as amended, save rule 5). The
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

const MINUTES_IN_DAY = 24 * 60;

/** The default time a save can store. Midnight (24:00) has none: Prisma cannot write it, and a show with no time already goes last. */
function writableDefault(label: unknown): Date | null {
  const minutes = typeof label === "string" ? defaultMinutes(label) : null;
  return minutes === null || minutes >= MINUTES_IN_DAY ? null : new Date(minutes * 60_000);
}

/** The time fields of a stored show. */
export interface StoredTime {
  timeLabel: string | null;
  scheduledTime: Date | null;
  scheduledTimeCertainty: string;
}

/**
 * The values of a show's save with the label's default time filled in, marked "possible". It acts
 * only when the save writes the label or the time, and gives no time of its own. A stored default
 * follows its label: "Early" changed to "Late" moves from 20:00 to 22:00, and a cleared label
 * clears it. A sourced time stays. `stored` is null for a new show. Pure: no database.
 */
export function withDefaultTime(values: Record<string, unknown>, stored: StoredTime | null): Record<string, unknown> {
  if (!("timeLabel" in values) && !("scheduledTime" in values)) return values;
  if (values.scheduledTime instanceof Date) return values;
  const label = "timeLabel" in values ? values.timeLabel : (stored?.timeLabel ?? null);
  const time = writableDefault(label);
  const kept = "scheduledTime" in values ? null : (stored?.scheduledTime ?? null);
  if (kept !== null) {
    const isDefault = stored?.scheduledTimeCertainty === "POSSIBLE" && kept.getTime() === writableDefault(stored.timeLabel)?.getTime();
    if (!isDefault || kept.getTime() === time?.getTime()) return values;
    if (time === null) return { ...values, scheduledTime: null, scheduledTimeCertainty: "CONFIRMED" };
  }
  return time === null ? values : { ...values, scheduledTime: time, scheduledTimeCertainty: "POSSIBLE" };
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

/** A show on a date that a new show with no time ties with: its ID, its version and its order. */
export interface TiedShow {
  id: number;
  rev: number;
  orderOnDate: number | null;
}

/** The orders a new show needs: its own, and the order each tied show with none gets. */
export interface NewShowOrders {
  orderOnDate: number | null;
  others: Array<{ id: number; rev: number; orderOnDate: number }>;
}

/**
 * The orders a new show with no time needs on its date (rule 5): the next order for the new show,
 * and an order for each show it ties with that has none. Those shows get the free numbers from 1,
 * in ID order; the new show gets the number after the highest. With no tie the new show needs no
 * order. Pure: no database.
 */
export function newShowOrders(tied: readonly TiedShow[]): NewShowOrders {
  if (tied.length === 0) return { orderOnDate: null, others: [] };
  const used = new Set(tied.flatMap((show) => (show.orderOnDate === null ? [] : [show.orderOnDate])));
  const others: NewShowOrders["others"] = [];
  let next = 1;
  for (const show of tied.filter((s) => s.orderOnDate === null).sort((a, b) => a.id - b.id)) {
    while (used.has(next)) next += 1;
    used.add(next);
    others.push({ id: show.id, rev: show.rev, orderOnDate: next });
  }
  return { orderOnDate: Math.max(...used) + 1, others };
}

type TiedReader = { show: { findMany(args: { where: Prisma.ShowWhereInput; select: { id: true; rev: true; orderOnDate: true } }): Promise<TiedShow[]> } };

/**
 * The orders a new show with no time needs on this date (`newShowOrders`), from the shows already
 * on it with no time. A date that is not a full date ties with no show. One query; none for such a date.
 */
export async function ordersForNewShow(db: TiedReader, date: { year: number | null; month: number | null; day: number | null }): Promise<NewShowOrders> {
  if (dateAndTimeKey({ dateYear: date.year, dateMonth: date.month, dateDay: date.day, scheduledTime: null }) === null) return newShowOrders([]);
  const tied = await db.show.findMany({
    where: { dateYear: date.year, dateMonth: date.month, dateDay: date.day, scheduledTime: null },
    select: { id: true, rev: true, orderOnDate: true },
  });
  return newShowOrders(tied);
}
