import { beforeAll, describe, expect, it } from "vitest";
import { listShowsThatWereNot } from "@/lib/data/public/show-werent";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addNote, addSet, addShow, entity, listValue, row } from "../support/show-builder";

// The "Shows that weren't" page (data-model item 149) on invented shows: the three kinds it lists,
// and the shows that count nowhere but are not one of them.

const db = getPrisma();

const ids = { canceled: 0, spurious: 0, absent: 0 };

beforeAll(async () => {
  await resetDatabase(db);
  const hunter = await entity("PERSON");
  await row("people", ["id", "name", "key"], [hunter, "Invented Hunter", "robert-hunter"]);
  const absentFrom = async (column: "showId" | "setId", id: number) =>
    row("lineup_entries", ["id", "personId", column, "absent"], [await entity("LINEUP_ENTRY"), hunter, id, true]);

  ids.canceled = await addShow({ slug: "1980-03-01", year: 1980, month: 3, day: 1, status: "CANCELED" });
  await addNote("Called off for rain.", true, ids.canceled);
  await addNote("zz private note", false, ids.canceled);
  ids.spurious = await addShow({ slug: "1979-05-01", year: 1979, month: 5, day: 1, status: "SPURIOUS" });
  ids.absent = await addShow({ slug: "1981-01-01", year: 1981, month: 1, day: 1 });
  await absentFrom("showId", ids.absent);

  // Not on the page: a show he sat out one set of, a show of unknown status, a studio session,
  // a private canceled show and a show that took place.
  const setAbsent = await addShow({ slug: "1981-02-01", year: 1981, month: 2, day: 1 });
  await absentFrom("setId", await addSet(setAbsent, await listValue("set_types", "name", "Invented set", { displayName: "" })));
  await addShow({ slug: "1981-03-01", year: 1981, month: 3, day: 1, status: "UNKNOWN" });
  const studio = await addShow({ slug: "1981-04-01", year: 1981, month: 4, day: 1 });
  const studioType = await listValue("show_types", "name", "Invented studio session", { includeInStats: false });
  await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [studioType, studio]);
  await addShow({ slug: "1981-05-01", year: 1981, month: 5, day: 1, status: "CANCELED", isPublic: false });
  await addShow({ slug: "1981-06-01", year: 1981, month: 6, day: 1 });
});

describe("shows that weren't", () => {
  it("lists every public canceled, spurious and Hunter-absent show in the show order, with its public notes, and no other show", async () => {
    const rows = await listShowsThatWereNot(db);
    expect(rows.map((one) => one.card.id)).toEqual([ids.spurious, ids.canceled, ids.absent]);
    expect(rows.map((one) => one.notice)).toEqual([
      "Spurious: this show did not take place as listed",
      "Canceled",
      "Hunter did not perform at this show",
    ]);
    expect(rows.map((one) => one.notes.map((note) => note.body))).toEqual([[], ["Called off for rain."], []]);
  });
});
