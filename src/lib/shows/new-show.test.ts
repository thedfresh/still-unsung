import { describe, expect, it } from "vitest";
import { newShowOrders } from "@/lib/data/shows/show-times";
import { NEW_RECORD_ID } from "@/lib/records/new-records";
import { BLANK_NEW_SHOW, newShowEdits, readNewShow, NEW_SHOW_REF } from "./new-show";

// HSA-347: the new-show form of the admin show list. Invented data only.

const band = { id: 7, label: "Invented Band" };

describe("readNewShow", () => {
  it("takes a year, a month or a full date, with a place or a band", () => {
    expect(readNewShow({ ...BLANK_NEW_SHOW, date: "1980", band }).ok).toBe(true);
    expect(readNewShow({ ...BLANK_NEW_SHOW, date: "1980-02", place: { id: 3, label: "Invented Hall" } }).ok).toBe(true);
  });

  it("asks for the year, and for a place or a band, and passes on the date box's own error", () => {
    expect(readNewShow({ ...BLANK_NEW_SHOW, band })).toEqual({ ok: false, error: "Give the date as known: at least the year." });
    expect(readNewShow({ ...BLANK_NEW_SHOW, date: "1980" })).toEqual({ ok: false, error: "Give the place or the band, as known." });
    expect(readNewShow({ ...BLANK_NEW_SHOW, date: "Feb 4", band })).toMatchObject({ ok: false, error: expect.stringMatching(/Type the date as/) });
  });
});

describe("newShowOrders", () => {
  it("needs no order with no tie", () => {
    expect(newShowOrders([])).toEqual({ orderOnDate: null, others: [] });
  });

  it("gives a show with no order the first free number, and the new show the next", () => {
    expect(newShowOrders([{ id: 5, rev: 2, orderOnDate: null }])).toEqual({ orderOnDate: 2, others: [{ id: 5, rev: 2, orderOnDate: 1 }] });
    expect(newShowOrders([{ id: 5, rev: 1, orderOnDate: 1 }, { id: 6, rev: 1, orderOnDate: 2 }])).toEqual({ orderOnDate: 3, others: [] });
    expect(newShowOrders([{ id: 9, rev: 1, orderOnDate: 2 }, { id: 4, rev: 1, orderOnDate: null }])).toEqual({ orderOnDate: 3, others: [{ id: 4, rev: 1, orderOnDate: 1 }] });
  });
});

describe("newShowEdits", () => {
  const span = { start: { year: 1980, month: 2, day: 4 }, end: null };

  it("creates the show with its date, band, show type and order, then orders the show it ties with", () => {
    const edits = newShowEdits({ ...BLANK_NEW_SHOW, date: "1980-02-04", band }, span, 1, { orderOnDate: 2, others: [{ id: 5, rev: 3, orderOnDate: 1 }] });
    expect(edits).toEqual([
      {
        op: "create",
        type: "Show",
        ref: NEW_SHOW_REF,
        fields: { dateYear: 1980, dateMonth: 2, dateDay: 4, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED", bandId: 7, showTypeId: 1, orderOnDate: 2 },
      },
      { op: "update", type: "Show", id: 5, rev: 3, fields: { orderOnDate: 1 } },
    ]);
  });

  it("names no place name for a stored place, and makes a new place with its one name first", () => {
    const stored = newShowEdits({ ...BLANK_NEW_SHOW, place: { id: 3, label: "Invented Hall" } }, span, 1, { orderOnDate: null, others: [] });
    expect(stored[0].fields).toMatchObject({ placeId: 3 });
    expect(stored[0].fields).not.toHaveProperty("placeNameId");
    const made = newShowEdits({ ...BLANK_NEW_SHOW, place: { id: NEW_RECORD_ID, label: "Invented Barn" } }, span, 1, { orderOnDate: null, others: [] });
    expect(made.map((edit) => edit.type)).toEqual(["Place", "PlaceName", "Show"]);
    expect(made[2].fields).toMatchObject({ placeId: { ref: "new-place" }, placeNameId: { ref: "new-place-name" } });
  });
});
