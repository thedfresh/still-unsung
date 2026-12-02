import { beforeAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { showOrderBy, withinDatesSql } from "@/lib/data/order";
import { getPrisma } from "@/lib/db";
import { endKey, liesWithin, startKey, type PartialDateParts } from "@/lib/order/date-range";
import { sortName } from "@/lib/order/names";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow } from "../support/show-builder";

// The one show order and the SQL forms of the order rules (HSA-270): the view `show_order`, the
// function `sort_name` and `withinDatesSql`, each checked against its rule in code.

const db = getPrisma();

/** The shows in the expected order. Each is made in the order of `MADE`, so the IDs run against it. */
const EXPECTED = [
  "noYear", // a show with no year first
  "yearOnly", // 1971: before every show of its year
  "yearOnly2", // 1971, slug number 2: after the slug without a number, though made first
  "monthOnly", // 1971-05: before the dated shows of May
  "dated", // 1971-05-01
  "ordered", // 1971-06-10, order on the date 1, labelled "Late": the stored order wins
  "timed", // 1971-06-10, a start time: before the shows without one
  "plain", // 1971-06-10, no label
  "early", // 1971-06-10, "Early"
  "late", // 1971-06-10, "Late"
  "other", // 1971-06-10, any other label ("Midnight")
] as const;
type Key = (typeof EXPECTED)[number];
const MADE: Key[] = ["other", "late", "early", "plain", "timed", "ordered", "dated", "monthOnly", "yearOnly2", "yearOnly", "noYear"];

const ids = {} as Record<Key, number>;

beforeAll(async () => {
  await resetDatabase(db);
  const june10 = { year: 1971, month: 6, day: 10 };
  const specs: Record<Key, Parameters<typeof addShow>[0]> = {
    noYear: { slug: "order-no-year", year: null },
    yearOnly: { slug: "1971-xx-xx", year: 1971 },
    yearOnly2: { slug: "1971-xx-xx-2", year: 1971 },
    monthOnly: { slug: "1971-05-xx", year: 1971, month: 5 },
    dated: { slug: "1971-05-01", year: 1971, month: 5, day: 1 },
    ordered: { slug: "1971-06-10-ordered", ...june10, orderOnDate: 1, timeLabel: "Late" },
    timed: { slug: "1971-06-10-timed", ...june10, scheduledTime: "20:00" },
    plain: { slug: "1971-06-10", ...june10 },
    early: { slug: "1971-06-10-early", ...june10, timeLabel: "Early" },
    late: { slug: "1971-06-10-late", ...june10, timeLabel: "late" },
    other: { slug: "1971-06-10-midnight", ...june10, timeLabel: "Midnight" },
  };
  for (const key of MADE) ids[key] = await addShow(specs[key]);
});

describe("the show order (view show_order)", () => {
  it("gives every show an ordinal in the one order, against the ID order", async () => {
    const rows = await db.showOrder.findMany({ orderBy: { ordinal: "asc" }, select: { id: true, ordinal: true } });
    expect(rows.map((row) => row.id)).toEqual(EXPECTED.map((key) => ids[key]));
    expect(rows.map((row) => row.ordinal)).toEqual(EXPECTED.map((_, i) => i + 1));
  });

  it("is the order of a Prisma read through showOrderBy, both ways", async () => {
    const asc = await db.show.findMany({ orderBy: showOrderBy(), select: { id: true } });
    expect(asc.map((row) => row.id)).toEqual(EXPECTED.map((key) => ids[key]));
    const desc = await db.show.findMany({ orderBy: showOrderBy("desc"), select: { id: true } });
    expect(desc.map((row) => row.id)).toEqual(EXPECTED.map((key) => ids[key]).reverse());
  });
});

describe("the time label on one date", () => {
  it("puts an afternoon show before an early show when neither has a stored order", async () => {
    const date = { year: 1972, month: 3, day: 4 };
    const early = await addShow({ slug: "1972-03-04-early", ...date, timeLabel: "Early" });
    const afternoon = await addShow({ slug: "1972-03-04-afternoon", ...date, timeLabel: "Afternoon" });
    const rows = await db.show.findMany({ where: { id: { in: [early, afternoon] } }, orderBy: showOrderBy(), select: { id: true } });
    expect(rows.map((row) => row.id)).toEqual([afternoon, early]);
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
