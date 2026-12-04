import { beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { compareShows, orderedShowIds, SHOW_ORDER_SELECT, showIndex, showNeighbours, showOrderSql, withinDatesSql } from "@/lib/data/order";
import { getPrisma } from "@/lib/db";
import { endKey, liesWithin, startKey, type PartialDateParts } from "@/lib/order/date-range";
import { sortName } from "@/lib/order/names";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow } from "../support/show-builder";

// The one show order (HSA-291, HSA-284): the comparator, the SQL form and the show index must agree.
// The SQL forms of the other order rules (HSA-270): the function `sort_name` and `withinDatesSql`,
// each checked against its rule in code.

const db = getPrisma();

/**
 * The shows in the expected order (item 95 as amended): date parts, then the time whatever its
 * certainty, then the order on the date, then the ID. Each is made in the order of `MADE`, so the
 * IDs run against it.
 */
const EXPECTED = [
  "noYear", // a show with no year first
  "yearOnly", // 1971-xx-xx
  "monthOnly", // 1971-05
  "dated", // 1971-05-01
  "afternoon", // 1971-06-10 at 14:00, possible (Afternoon), order 3: the time wins over the order
  "eightA", // 20:00, confirmed, order 1
  "eightB", // 20:00, possible (Early), order 2: a shared time, so the order decides
  "late", // 22:00, possible (Late)
  "midnight", // 24:00, confirmed: the last time of its own date
  "noTimeOne", // no time, order 1: after every show with a time
  "tiedB", // no time, order 2, made first: ties with tiedA on the order, so the lower ID first
  "tiedA", // no time, order 2
  "noTimeNone", // no time, no order: last
  "timeNoOrder", // 1971-07-01 at 19:00, no order: before the show with an order and no time
  "orderNoTime", // 1971-07-01, order 1, no time
] as const;
type Key = (typeof EXPECTED)[number];
const MADE: Key[] = [
  "orderNoTime", "timeNoOrder", "noTimeNone", "tiedB", "tiedA", "noTimeOne", "midnight", "late", "eightB", "eightA",
  "afternoon", "dated", "monthOnly", "yearOnly", "noYear",
];

const ids = {} as Record<Key, number>;

beforeAll(async () => {
  await resetDatabase(db);
  const june10 = { year: 1971, month: 6, day: 10 };
  const july1 = { year: 1971, month: 7, day: 1 };
  const possible = { scheduledTimeCertainty: "POSSIBLE" };
  const specs: Record<Key, Parameters<typeof addShow>[0]> = {
    noYear: { slug: "order-no-year", year: null },
    yearOnly: { slug: "1971-xx-xx", year: 1971 },
    monthOnly: { slug: "1971-05-xx", year: 1971, month: 5 },
    dated: { slug: "1971-05-01", year: 1971, month: 5, day: 1 },
    afternoon: { slug: "1971-06-10-afternoon", ...june10, timeLabel: "Afternoon", scheduledTime: "14:00", ...possible, orderOnDate: 3 },
    eightA: { slug: "1971-06-10-eight-a", ...june10, scheduledTime: "20:00", orderOnDate: 1 },
    eightB: { slug: "1971-06-10-early", ...june10, timeLabel: "Early", scheduledTime: "20:00", ...possible, orderOnDate: 2 },
    late: { slug: "1971-06-10-late", ...june10, timeLabel: "Late", scheduledTime: "22:00", ...possible },
    midnight: { slug: "1971-06-10-midnight", ...june10, timeLabel: "Midnight", scheduledTime: "24:00" },
    noTimeOne: { slug: "1971-06-10-one", ...june10, orderOnDate: 1 },
    tiedA: { slug: "1971-06-10-tied-a", ...june10, orderOnDate: 2 },
    tiedB: { slug: "1971-06-10-tied-b", ...june10, orderOnDate: 2 },
    noTimeNone: { slug: "1971-06-10-none", ...june10 },
    orderNoTime: { slug: "1971-07-01-order", ...july1, orderOnDate: 1 },
    timeNoOrder: { slug: "1971-07-01-time", ...july1, scheduledTime: "19:00" },
  };
  for (const key of MADE) ids[key] = await addShow(specs[key]);
});

const EXPECTED_IDS = () => EXPECTED.map((key) => ids[key]);

describe("the one show order", () => {
  it("is the order of the comparator, whatever order the rows arrive in", async () => {
    const rows = await db.show.findMany({ select: SHOW_ORDER_SELECT });
    expect([...rows].sort(compareShows).map((row) => row.id)).toEqual(EXPECTED_IDS());
    expect([...rows].reverse().sort(compareShows).map((row) => row.id)).toEqual(EXPECTED_IDS());
  });

  it("gives the exact reverse in descending order, from the comparator and from orderedShowIds", async () => {
    const rows = await db.show.findMany({ select: SHOW_ORDER_SELECT });
    const reversed = [...EXPECTED_IDS()].reverse();
    expect([...rows].sort((a, b) => compareShows(b, a)).map((row) => row.id)).toEqual(reversed);
    expect(await orderedShowIds(db, {}, "desc")).toEqual(reversed);
  });

  it("is the order of the SQL form, which agrees with the comparator", async () => {
    const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT sh.id FROM shows sh ORDER BY ${showOrderSql("sh")}`);
    expect(rows.map((row) => row.id)).toEqual(EXPECTED_IDS());
  });

  it("is the order of the show index, with each show's place, previous and next", async () => {
    const index = await showIndex(db);
    expect(index.shows.map((show) => show.id)).toEqual(EXPECTED_IDS());
    expect(index.shows.map((show) => show.position)).toEqual(EXPECTED.map((_, at) => at));
    expect(index.previous(ids.afternoon)?.id).toBe(ids.dated);
    expect(index.next(ids.afternoon)?.id).toBe(ids.eightA);
    expect(index.previous(ids.noYear)).toBeNull();
    expect(index.next(ids.orderNoTime)).toBeNull();
    expect(index.previous(ids.afternoon, (show) => show.dateYear === 1971 && show.dateMonth === 5 && show.dateDay === null)?.id).toBe(ids.monthOnly);
    expect(index.positionOf(-1)).toBeUndefined();
    expect(index.sort([ids.midnight, ids.noYear, ids.dated], (id) => id)).toEqual([ids.noYear, ids.dated, ids.midnight]);
  });

  it("gives the shows just before and after a show, none at the ends, and keeps to the shows asked for (S15)", async () => {
    expect(await showNeighbours(db, ids.afternoon)).toEqual({ previous: ids.dated, next: ids.eightA });
    expect(await showNeighbours(db, ids.tiedB)).toEqual({ previous: ids.noTimeOne, next: ids.tiedA });
    expect(await showNeighbours(db, ids.noYear)).toEqual({ previous: null, next: ids.yearOnly });
    expect(await showNeighbours(db, ids.orderNoTime)).toEqual({ previous: ids.timeNoOrder, next: null });
    // A narrower walk skips the shows it leaves out; a show outside it has no neighbours.
    const notDated = { id: { not: ids.dated } };
    expect(await showNeighbours(db, ids.afternoon, notDated)).toEqual({ previous: ids.monthOnly, next: ids.eightA });
    expect(await showNeighbours(db, ids.dated, notDated)).toEqual({ previous: null, next: null });
  });
});

describe("the name sort in SQL (sort_name)", () => {
  it("agrees with sortName in code", async () => {
    const names = ["The Band", "A Day in the Life", "An Evening", "Another Day", "The", '"William Tell" Bridge', "(Get Your Kicks on) Route 66", '"The Band"', "...", "  The Wheel  ", "Éléonore", "Alabama"];
    const rows = await query<{ name: string; sorted: string }>(`SELECT n AS name, sort_name(n) AS sorted FROM unnest($1::text[]) AS n`, [names]);
    expect(rows.map((row) => row.sorted)).toEqual(names.map(sortName));
  });
});

describe("the partial-date range in SQL (withinDatesSql)", () => {
  const d = (year: number, month: number | null = null, day: number | null = null): PartialDateParts => ({ year, month, day });
  const ranges: [PartialDateParts, PartialDateParts][] = [
    [d(1971), d(1971)],
    [d(1971, 5), d(1971, 5)],
    [d(1971, 5, 1), d(1971, 6, 10)],
    [d(1970), d(1971, 5)],
    [d(1971, 6), d(1972)],
  ];

  it("keeps the same shows as liesWithin, for every range", async () => {
    const shows = await db.show.findMany({ select: { id: true, dateYear: true, dateMonth: true, dateDay: true } });
    for (const [from, to] of ranges) {
      const rows = await db.$queryRaw<{ id: number }[]>(
        Prisma.sql`SELECT sh.id FROM shows sh WHERE ${withinDatesSql("sh", startKey(from), endKey(to))} ORDER BY sh.id`,
      );
      const inCode = shows
        .filter((show) => liesWithin({ year: show.dateYear, month: show.dateMonth, day: show.dateDay }, from, to))
        .map((show) => show.id)
        .sort((a, b) => a - b);
      expect(rows.map((row) => row.id), JSON.stringify([from, to])).toEqual(inCode);
    }
  });
});
