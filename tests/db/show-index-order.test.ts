import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { indexSteps } from "@/lib/data/index-steps";
import { shownShowIds } from "@/lib/data/shows/index-order";
import { listShows, type ShowListRow } from "@/lib/data/shows/list";
import { getPrisma } from "@/lib/db";
import { gridStateOf, shownGridRows } from "@/lib/lists/grid";
import { SHOW_GRID } from "@/lib/shows/index-grid";
import { query } from "../support/auth-fixtures";
import { queryCounter } from "../support/query-counter";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";

// A show's previous and next links step through the same shows, in the same order, as the Shows
// index's grid, without reading the grid's rows: every open of a show runs this read. On the
// generated archive.

const db = getPrisma();
const counter = queryCounter();
let rows: ShowListRow[];

beforeAll(async () => {
  await resetDatabase(db);
  const { ids } = await seedRealisticArchive();
  // What the generated archive has none of: shows with no year, and one that runs into the new year.
  await query(`UPDATE shows SET "dateYear" = NULL, "dateMonth" = NULL, "dateDay" = NULL WHERE id = ANY($1::int[])`, [[ids.shows[3], ids.shows[40]]]);
  await query(`UPDATE shows SET "dateYear" = 1981, "dateMonth" = 12, "dateDay" = 31, "dateEndYear" = 1982, "dateEndMonth" = 1, "dateEndDay" = 1 WHERE id = $1`, [ids.shows[7]]);
  rows = (await listShows("", db)).rows;
}, 120_000);

afterAll(async () => {
  await counter.client.$disconnect();
});

const grid = (params: URLSearchParams) => shownGridRows(rows, gridStateOf(params, SHOW_GRID), SHOW_GRID).map((row) => row.id);
const SORTS = SHOW_GRID.sorts.flatMap(({ key }) => [`sort=${key}&dir=asc`, `sort=${key}&dir=desc`]);

describe("the order that a show's previous and next links follow", () => {
  it.each(["", ...SORTS, "sort=newest", "sort=recent"])("is the grid's order for the sort %j", async (sort) => {
    const params = new URLSearchParams(sort);
    expect(await shownShowIds(params, db)).toEqual(grid(params));
  });

  it("keeps the shows each chip keeps, alone and with a search and a sort", async () => {
    const { when, names } = rows.find((row) => row.placeName !== null && row.grid.when.year !== null)!.grid;
    const chips = [`year=${when.year}`, "year=1981", "year=1982", "group=ad-hoc", "group=guest-appearances", "wordsNotDone=1", "noSource=1", "notPublic=1", "status=TOOK_PLACE", "status=CANCELED", "year=abc", "group=bogus", "status=BOGUS"];
    const searches = [`q=${when.year}`, `q=${when.year}-${String(when.month).padStart(2, "0")}`, `q=${encodeURIComponent(names[0].slice(0, 5).toUpperCase())}`, "q=no+such+place"];
    for (const text of [...chips, ...searches, ...chips.map((chip) => `${chip}&${searches[2]}&sort=place`), `${chips[0]}&wordsNotDone=1&dir=desc`]) {
      const params = new URLSearchParams(text);
      expect(await shownShowIds(params, db), text).toEqual(grid(params));
    }
  });

  it("the plain index's links read the order and two names, never the index's rows", async () => {
    const [before, id, after] = grid(new URLSearchParams()).slice(10, 13);
    counter.reset();
    const steps = await indexSteps(`/admin/shows/${id}`, new URLSearchParams(), counter.client);
    expect([steps.previous?.href, steps.next?.href]).toEqual([`/admin/shows/${before}`, `/admin/shows/${after}`]);
    const queries = counter.queries();
    expect(queries.filter((sql) => /"(segments|citations|sets)"/.test(sql))).toEqual([]);
    expect(queries.length).toBeLessThanOrEqual(6);
  });
});
