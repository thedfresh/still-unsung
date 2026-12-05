import { describe, expect, it } from "vitest";
import { newRecordEdits } from "@/lib/records/new-records";
import { madeInSave } from "../support/made-in-save";

// HSA-335: a place or a band made in the show editor's save, before the show change that uses
// it, from the edits the draft builds (`newRecordEdits`). One undo removes all. Invented data only.

const { db, save, undo, makeShow } = madeInSave();

describe("a new place and a new band made with the show", () => {
  it("makes the place with its name and the band in one change, the show uses them, and one undo removes all", async () => {
    const showId = await makeShow();
    const changesetId = await save([
      ...newRecordEdits("place", "Invented Hall"),
      ...newRecordEdits("band", "Invented Band"),
      { op: "update", type: "Show", id: showId, rev: 1, fields: { placeId: { ref: "new-place" }, placeNameId: { ref: "new-place-name" }, bandId: { ref: "new-band" } } },
    ]);
    const place = await db.place.findFirstOrThrow({ include: { names: true } });
    expect(place.names.map((name) => [name.name, name.position])).toEqual([["Invented Hall", 1]]);
    expect(place.slug).toBe("invented-hall");
    const band = await db.band.findFirstOrThrow();
    expect([band.name, band.slug, band.isHunterBand]).toEqual(["Invented Band", "invented-band", false]);
    const stored = await db.show.findUniqueOrThrow({ where: { id: showId } });
    expect([stored.placeId, stored.placeNameId, stored.bandId]).toEqual([place.id, place.names[0].id, band.id]);

    expect((await undo(changesetId)).status).toBe("undone");
    expect(await db.place.count()).toBe(0);
    expect(await db.placeName.count()).toBe(0);
    expect(await db.band.count()).toBe(0);
    expect(await db.show.findUniqueOrThrow({ where: { id: showId }, select: { placeId: true, bandId: true } })).toEqual({ placeId: null, bandId: null });
  });
});
