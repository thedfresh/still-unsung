import { beforeEach, describe, expect, it } from "vitest";
import { getAdjacentPublicShows } from "@/lib/data/public/show";
import { showIndex } from "@/lib/data/order";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow, entity, row } from "../support/show-builder";

// The previous and next show of the public show page (HSA-441): the one show order, only shows a
// reader can open, and a link that names its target. Invented shows only.

const db = getPrisma();

async function place(name: string): Promise<number> {
  const id = await entity("PLACE");
  await query(`INSERT INTO places (id, "updatedAt") VALUES ($1, now())`, [id]);
  const nameId = await entity("PLACE_NAME");
  await row("place_names", ["id", "placeId", "name", "position"], [nameId, id, name, 1]);
  return id;
}

let ids: Record<string, number>;

beforeEach(async () => {
  await resetDatabase(db);
  const hall = await place("Test Hall");
  ids = {
    yearOnly: await addShow({ slug: "n-1970", year: 1970 }),
    monthOnly: await addShow({ slug: "n-1970-05", year: 1970, month: 5 }),
    dated: await addShow({ slug: "n-1970-05-01", year: 1970, month: 5, day: 1, placeId: hall }),
    // Two shows on one date: the order on the date decides, then the ID.
    tiedFirst: await addShow({ slug: "n-1970-06-10-a", year: 1970, month: 6, day: 10, orderOnDate: 1, placeId: hall }),
    tiedSecond: await addShow({ slug: "n-1970-06-10-b", year: 1970, month: 6, day: 10, orderOnDate: 2, timeLabel: "Late" }),
    // Not open to a reader: it is skipped.
    hidden: await addShow({ slug: "n-1970-07-01", year: 1970, month: 7, day: 1, isPublic: false }),
    last: await addShow({ slug: "n-1970-08-01", year: 1970, month: 8, day: 1 }),
  };
});

describe("getAdjacentPublicShows", () => {
  it("walks the shows in the show order, partial dates and shows on one date included, and names each target by its date (and label) and venue", async () => {
    expect(await getAdjacentPublicShows(ids.monthOnly, db)).toEqual({
      prev: { slug: "n-1970", label: "1970", date: "1970", dateDoubt: null, place: null, placeDoubt: null },
      next: { slug: "n-1970-05-01", label: "1970-05-01, Test Hall", date: "1970-05-01", dateDoubt: null, place: "Test Hall", placeDoubt: null },
    });
    expect((await getAdjacentPublicShows(ids.dated, db)).prev?.label).toBe("1970-05");
    // HSA-567: the label the page prints follows the date.
    expect(await getAdjacentPublicShows(ids.tiedFirst, db)).toMatchObject({ prev: { slug: "n-1970-05-01" }, next: { slug: "n-1970-06-10-b", label: "1970-06-10 (Late)", date: "1970-06-10 (Late)" } });
    expect(await getAdjacentPublicShows(ids.tiedSecond, db)).toMatchObject({ prev: { slug: "n-1970-06-10-a", label: "1970-06-10, Test Hall" } });
  });

  it("skips a show a reader cannot open, and leaves out the link at either end", async () => {
    expect((await getAdjacentPublicShows(ids.tiedSecond, db)).next?.slug).toBe("n-1970-08-01");
    expect((await getAdjacentPublicShows(ids.last, db)).prev?.slug).toBe("n-1970-06-10-b");
    expect(await getAdjacentPublicShows(ids.yearOnly, db)).toMatchObject({ prev: null, next: { slug: "n-1970-05" } });
    expect(await getAdjacentPublicShows(ids.last, db)).toMatchObject({ next: null });
  });

  it("gives the same neighbours as the show index order", async () => {
    const order = (await showIndex(db)).shows;
    for (const [at, show] of order.entries()) {
      const { prev, next } = await getAdjacentPublicShows(show.id, db);
      expect([prev?.slug ?? null, next?.slug ?? null]).toEqual([order[at - 1]?.slug ?? null, order[at + 1]?.slug ?? null]);
    }
    expect(order.length).toBe(6);
  });
});
