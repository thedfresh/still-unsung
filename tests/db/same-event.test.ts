import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sameEvent } from "@/lib/data/shows/same-event";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addShow } from "../support/show-builder";

// An event is a name on its shows (data-model item 147): the shows with one name in one year are
// one event, and the same name in other years is listed apart. Invented data only.

const db = getPrisma();
const ids = { first: 0, second: 0, hidden: 0, later: 0, earlier: 0, noYear: 0, other: 0, plain: 0 };

async function show(slug: string, year: number | null, eventName: string | null, isPublic = true, month = 7): Promise<number> {
  const id = await addShow({ slug, year, month: year === null ? null : month, day: year === null ? null : 1, isPublic });
  await query(`UPDATE shows SET "eventName" = $2 WHERE id = $1`, [id, eventName]);
  return id;
}

beforeAll(async () => {
  await resetDatabase(db);
  ids.second = await show("1997-07-02", 1997, "Invented Fest", true, 8);
  ids.first = await show("1997-07-01", 1997, "Invented Fest");
  ids.hidden = await show("1997-07-03", 1997, "Invented Fest", false);
  ids.later = await show("1998-07-01", 1998, "Invented Fest");
  ids.earlier = await show("1996-07-01", 1996, "Invented Fest");
  ids.noYear = await show("xxxx-invented", null, "Invented Fest");
  ids.other = await show("1997-07-04", 1997, "Another Fest");
  ids.plain = await show("1997-07-05", 1997, null);
});
afterAll(async () => {
  await db.$disconnect();
});

describe("sameEvent", () => {
  it("lists the other visible shows of the name in the same year, and in other years, in the show order", async () => {
    const found = await sameEvent(ids.first, db);
    expect(found?.name).toBe("Invented Fest");
    expect(found?.sameYear.map((one) => one.id)).toEqual([ids.second]);
    expect(found?.otherYears.map((one) => one.id)).toEqual([ids.noYear, ids.earlier, ids.later]);
  });

  it("gives nothing for a show with no event name or a private show", async () => {
    expect(await sameEvent(ids.plain, db)).toBeNull();
    expect(await sameEvent(ids.hidden, db)).toBeNull();
  });
});
