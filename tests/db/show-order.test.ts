import { beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { compareShows, orderedShowIds, SHOW_ORDER_SELECT, showIndex, showOrderSql, withinDatesSql } from "@/lib/data/order";
import { getPrisma } from "@/lib/db";
import { endKey, liesWithin, startKey, type PartialDateParts } from "@/lib/order/date-range";
import { sortName } from "@/lib/order/names";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow } from "../support/show-builder";

// The one show order (HSA-291): the `orderBy` builder, the comparator and the show index must agree.
// The SQL forms of the other order rules (HSA-270): the function `sort_name` and `withinDatesSql`,
// each checked against its rule in code.

const db = getPrisma();

/**
 * The shows in the expected order: the old `show_order` view's rule, ported unchanged (HSA-291).
 * Each is made in the order of `MADE`, so the IDs run against it.
 */
const EXPECTED = [
  "noYear", // a show with no year first
  "yearOnly", // 1971-xx-xx, no slug number: before "1971-xx-xx-2", although made later
  "yearOnly2", // 1971-xx-xx-2
  "monthOnly", // 1971-05
  "dated", // 1971-05-01
  "ordered", // 1971-06-10, order 1, label "Late": the stored order wins over the label
  "orderedTwo", // 1971-06-10, order 2
  "orderedTime", // 1971-06-10, no order, a start time
  "tiedB", // 1971-06-10, no order, no label, made first: ties with tiedA, the lower ID first
  "tiedA",
  "afternoon", // "afternoon", any case
  "early", // "early", mixed case
  "late", // "LATE"
  "other", // any other label ("Midnight")
  "orderNoTime", // 1971-07-01, an order and no time: before the show with a time and no order
  "timeNoOrder", // 1971-07-01, a time and no order
] as const;
type Key = (typeof EXPECTED)[number];
const MADE: Key[] = [
  "timeNoOrder", "other", "tiedB", "late", "orderNoTime", "early", "afternoon", "tiedA", "orderedTime",
  "orderedTwo", "ordered", "dated", "monthOnly", "yearOnly2", "yearOnly", "noYear",
];

const ids = {} as Record<Key, number>;

beforeAll(async () => {
  await resetDatabase(db);
  const june10 = { year: 1971, month: 6, day: 10 };
  const july1 = { year: 1971, month: 7, day: 1 };
  const specs: Record<Key, Parameters<typeof addShow>[0]> = {
    noYear: { slug: "order-no-year", year: null },
    yearOnly: { slug: "1971-xx-xx", year: 1971 },
    yearOnly2: { slug: "1971-xx-xx-2", year: 1971 },
    monthOnly: { slug: "1971-05-xx", year: 1971, month: 5 },
    dated: { slug: "1971-05-01", year: 1971, month: 5, day: 1 },
    ordered: { slug: "1971-06-10-ordered", ...june10, orderOnDate: 1, timeLabel: "Late" },
    orderedTwo: { slug: "1971-06-10-ordered-two", ...june10, orderOnDate: 2 },
    orderedTime: { slug: "1971-06-10-timed", ...june10, scheduledTime: "20:00" },
    tiedA: { slug: "1971-06-10-tied-a", ...june10 },
    tiedB: { slug: "1971-06-10-tied-b", ...june10 },
    afternoon: { slug: "1971-06-10-afternoon", ...june10, timeLabel: "afternoon" },
    early: { slug: "1971-06-10-early", ...june10, timeLabel: "EaRly" },
    late: { slug: "1971-06-10-late", ...june10, timeLabel: "LATE" },
    other: { slug: "1971-06-10-midnight", ...june10, timeLabel: "Midnight" },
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

  it("puts the shows with orders 1 and 2 on one date in that order, and equal orders by ID", () => {
    const at = (key: Key) => EXPECTED_IDS().indexOf(ids[key]);
    expect(at("ordered")).toBeLessThan(at("orderedTwo"));
    expect(ids.tiedB).toBeLessThan(ids.tiedA);
    expect(at("tiedB")).toBe(at("tiedA") - 1);
  });

  it("puts an order without a time before a time without an order", () => {
    expect(EXPECTED_IDS().indexOf(ids.orderNoTime)).toBeLessThan(EXPECTED_IDS().indexOf(ids.timeNoOrder));
  });

  it("is the order of the SQL form, which agrees with the comparator", async () => {
    const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT sh.id FROM shows sh ORDER BY ${showOrderSql("sh")}`);
    expect(rows.map((row) => row.id)).toEqual(EXPECTED_IDS());
  });

  it("is the order of orderedShowIds, both ways", async () => {
    expect(await orderedShowIds(db)).toEqual(EXPECTED_IDS());
    expect(await orderedShowIds(db, {}, "desc")).toEqual(EXPECTED_IDS().reverse());
  });

  it("is the order of the show index, with each show's place, previous and next", async () => {
    const index = await showIndex(db);
    expect(index.shows.map((show) => show.id)).toEqual(EXPECTED_IDS());
    expect(index.shows.map((show) => show.position)).toEqual(EXPECTED.map((_, at) => at));
    expect(index.previous(ids.ordered)?.id).toBe(ids.dated);
    expect(index.next(ids.ordered)?.id).toBe(ids.orderedTwo);
    expect(index.previous(ids.noYear)).toBeNull();
    expect(index.next(ids.timeNoOrder)).toBeNull();
    expect(index.previous(ids.ordered, (show) => show.dateYear === 1971 && show.dateMonth === 5 && show.dateDay === null)?.id).toBe(ids.monthOnly);
    expect(index.positionOf(-1)).toBeUndefined();
    expect(index.sort([ids.other, ids.noYear, ids.dated], (id) => id)).toEqual([ids.noYear, ids.dated, ids.other]);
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
