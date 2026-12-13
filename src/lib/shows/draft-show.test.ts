import { describe, expect, it } from "vitest";
import { NEW_RECORD_ID, newBandNamed } from "@/lib/records/new-records";
import { draftOfData, toggleChange, type DraftDoc } from "./draft";
import { buildChanges } from "./draft-changes";
import { isAbsentAt, setAbsent, toggleAbsent } from "./draft-lineup";
import { addBill, addSet, patchSet, removeBill } from "./draft-ops";
import { datePreview, fillShowFields, newBandsInDraft, parseClock, settleNewRecords } from "./draft-show";
import type { ShowDraft } from "./edit-edits";
import type { EditLineupEntry, EditShowFacts, ShowEditData } from "./edit-types";
import { editShowExtras } from "./test-objects";

// The show's own facts in the editor (S8). Invented data only.

const HUNTER = { id: 99, label: "Robert Hunter" };
const show = (facts: Partial<EditShowFacts> = {}, lineup: EditLineupEntry[] = []): ShowEditData => ({
  id: 1, rev: 4, title: "Show", year: 1980, month: 2, day: 4, dateAsWritten: null, place: null, placeNameId: null, billedAs: null, band: null, status: "TOOK_PLACE",
  bill: [], lineup, lineupBands: [], instruments: [], sets: [], setTypes: [], incompleteReasons: [], defaultWorkKindId: null, publicHref: null, legacy: null,
  ...editShowExtras(facts),
});
const open = (data = show()) => draftOfData(data);
const edit = (doc: DraftDoc, patch: Partial<ShowDraft>): DraftDoc => ({ ...doc, show: { ...doc.show, fields: { ...doc.show.fields, ...patch } } });
const changesOf = (base: DraftDoc, work: DraftDoc) => buildChanges(base, work, []);
const fieldsOf = (base: DraftDoc, work: DraftDoc) => {
  const [change] = changesOf(base, work);
  expect(change?.error).toBeUndefined();
  return change?.edits[0]?.fields;
};

describe("the one date box", () => {
  it("starts from the stored date and range, and writes the start and end parts", () => {
    const stored = open(show({ endYear: 1980, endMonth: 2, endDay: 6 }));
    expect(stored.show.fields.date).toBe("1980-02-04 to 1980-02-06");
    // A changed date writes all six parts, so no part of the old date stays.
    const none = { dateEndYear: null, dateEndMonth: null, dateEndDay: null };
    expect(fieldsOf(stored, edit(stored, { date: "1980-02" }))).toEqual({ dateYear: 1980, dateMonth: 2, dateDay: null, ...none });
    const base = open();
    expect(fieldsOf(base, edit(base, { date: "1980-02-04 to 06" }))).toEqual({ dateYear: 1980, dateMonth: 2, dateDay: 4, dateEndYear: 1980, dateEndMonth: 2, dateEndDay: 6 });
    expect(fieldsOf(base, edit(base, { date: "" }))).toEqual({ dateYear: null, dateMonth: null, dateDay: null, ...none });
  });

  it("shows how the date reads on the page, with its doubt, or says what is wrong", () => {
    const fields = open().show.fields;
    expect(datePreview(fields)).toEqual({ text: "February 4, 1980" });
    expect(datePreview({ ...fields, date: "1980-02-04 to 1980-02-06", dateCertainty: "POSSIBLE" })).toEqual({ text: "February 4, 1980 to February 6, 1980 (possible)" });
    expect(datePreview({ ...fields, date: "1980" })).toEqual({ text: "1980" });
    expect(datePreview({ ...fields, date: "", dateAsWritten: "spring 1980" })).toEqual({ text: "spring 1980 (date as written)" });
    expect(datePreview({ ...fields, date: "Feb 4" })).toEqual({ error: expect.stringMatching(/Type the date as/) });
  });

  it("leaves a stored date or order the box cannot write back alone while it is not touched", () => {
    // An MCP save may store a one-day range or an order of 0; the editor opens such a show clean.
    const base = open(show({ endYear: 1980, endMonth: 2, endDay: 4, orderOnDate: 0 }));
    expect(changesOf(base, base)).toEqual([]);
    expect(fieldsOf(base, edit(base, { billedAs: "Invented Band" }))).toEqual({ billedAs: "Invented Band" });
    const [change] = changesOf(base, edit(base, { date: "1980-02-04 to 1980-02-03" }));
    expect(change.error).toMatch(/^The end of the range must come after its start/);
  });

  it("writes every date part, or the order, when a box that held such a value changes", () => {
    const base = open(show({ endYear: 1980, endMonth: 2, endDay: 4, orderOnDate: 0 }));
    // The stored end is a real number, not the box's stand-in "none": the fix clears it.
    expect(fieldsOf(base, edit(base, { date: "1980-02-04" }))).toEqual({ dateYear: 1980, dateMonth: 2, dateDay: 4, dateEndYear: null, dateEndMonth: null, dateEndDay: null });
    expect(fieldsOf(base, edit(base, { orderOnDate: "" }))).toEqual({ orderOnDate: null });
    // A readable stored date typed another way is still no change.
    const plain = open();
    expect(changesOf(plain, edit(plain, { date: "1980-2-4" }))).toEqual([]);
  });

  it("blocks the change with the reason when the box cannot be read", () => {
    const base = open();
    const [change] = changesOf(base, edit(base, { date: "1980-02-31" }));
    expect(change.error).toBe("That day does not exist in that month.");
  });
});

describe("the other show facts", () => {
  it("writes each field that differs, in the shape of the shared save", () => {
    const base = open();
    const work = edit(base, {
      dateCertainty: "POSSIBLE",
      timeLabel: " Late ",
      scheduledTime: "9:30",
      scheduledTimeCertainty: "PROBABLE",
      orderOnDate: "2",
      showTypeId: 2,
      publicMark: false,
      hunterCertainty: "PROBABLE",
    });
    const [change] = changesOf(base, work);
    expect(change.edits).toEqual([
      {
        op: "update",
        type: "Show",
        id: 1,
        rev: 4,
        fields: {
          dateCertainty: "POSSIBLE",
          timeLabel: "Late",
          scheduledTime: "09:30",
          scheduledTimeCertainty: "PROBABLE",
          orderOnDate: 2,
          showTypeId: 2,
          isPublic: false,
          hunterParticipationCertainty: "PROBABLE",
        },
      },
    ]);
    expect(change.lines.map((line) => line.field)).toEqual(["How sure of the date", "Time label", "Scheduled time", "How sure of the time", "Order on the date", "How sure of Hunter's part", "Who sees it"]);
  });

  it("counts a change only when the value differs from the stored show", () => {
    const base = open(show({ timeLabel: "Early", scheduledTime: "20:00", orderOnDate: 1 }));
    const there = edit(base, { date: "1981", timeLabel: "Late", scheduledTime: "21:00", orderOnDate: "3", publicMark: false, showTypeId: 2, dateCertainty: "PROBABLE", hunterCertainty: "POSSIBLE" });
    expect(changesOf(base, there)).toHaveLength(1);
    // Set back by hand, and the same values typed another way: no change at all.
    const back = edit(there, { date: "1980-2-4", timeLabel: " Early", scheduledTime: "20:00", orderOnDate: "1", publicMark: true, showTypeId: 1, dateCertainty: "CONFIRMED", hunterCertainty: "CONFIRMED" });
    expect(changesOf(base, back)).toEqual([]);
  });

  it("refuses a time or an order it cannot store, and leaves a stored 24:00 alone", () => {
    expect(parseClock("")).toEqual({ ok: true, time: null });
    expect(parseClock("23:59")).toEqual({ ok: true, time: "23:59" });
    expect(parseClock("24:00")).toEqual({ ok: false, error: expect.stringMatching(/24:00/) });
    expect(parseClock("8pm")).toEqual({ ok: false, error: expect.stringMatching(/20:30/) });
    const base = open();
    expect(changesOf(base, edit(base, { orderOnDate: "0" }))[0].error).toMatch(/whole number from 1/);
    const midnight = open(show({ timeLabel: "Midnight", scheduledTime: "24:00", scheduledTimeCertainty: "POSSIBLE" }));
    expect(fieldsOf(midnight, edit(midnight, { scheduledTimeCertainty: "CONFIRMED" }))).toEqual({ scheduledTimeCertainty: "CONFIRMED" });
  });

  it("sets, changes and clears the event and how sure the place and status are, with review lines (HSA-350)", () => {
    const base = open();
    const kind = (doc: DraftDoc, id: number | null, label: string | null): DraftDoc => ({ ...doc, show: { ...doc.show, eventKindLabel: label, fields: { ...doc.show.fields, eventKindId: id } } });
    const set = kind(edit(base, { eventName: " Test Folk Festival ", placeCertainty: "PROBABLE", statusCertainty: "POSSIBLE" }), 1, "festival");
    const [change] = changesOf(base, set);
    expect(change.edits[0].fields).toEqual({ placeCertainty: "PROBABLE", eventName: "Test Folk Festival", eventKindId: 1, statusCertainty: "POSSIBLE" });
    expect(change.lines).toEqual([
      { field: "How sure of the place", before: "Confirmed", after: "Probable" },
      { field: "Event", before: null, after: "Test Folk Festival" },
      { field: "Event kind", before: null, after: "festival" },
      { field: "How sure of the status", before: "Confirmed", after: "Possible" },
    ]);
    // A stored event: the draft opens with it, a change writes only what differs, and a clear writes none.
    const stored = open(show({ eventName: "Test Folk Festival", eventKindId: 1, placeCertainty: "POSSIBLE", statusCertainty: "UNKNOWN" }));
    expect(stored.show.fields).toMatchObject({ eventName: "Test Folk Festival", eventKindId: 1, placeCertainty: "POSSIBLE", statusCertainty: "UNKNOWN" });
    expect(stored.show.eventKindLabel).toBe("festival");
    expect(changesOf(stored, stored)).toEqual([]);
    expect(fieldsOf(stored, kind(stored, 2, "benefit"))).toEqual({ eventKindId: 2 });
    const cleared = kind(edit(stored, { eventName: "  ", placeCertainty: "CONFIRMED", statusCertainty: "CONFIRMED" }), null, null);
    expect(fieldsOf(stored, cleared)).toEqual({ placeCertainty: "CONFIRMED", eventName: null, eventKindId: null, statusCertainty: "CONFIRMED" });
    expect(changesOf(stored, cleared)[0].lines.find((line) => line.field === "Event kind")).toEqual({ field: "Event kind", before: "festival", after: null });
  });

  it("names the show type by its label in the review", () => {
    const base = open();
    const work = { ...base, show: { ...base.show, showTypeLabel: "Private party", fields: { ...base.show.fields, showTypeId: 2 } } };
    expect(changesOf(base, work)[0].lines).toEqual([{ field: "Show type", before: "Public performance", after: "Private party" }]);
  });
});

describe("did Hunter perform (item 127)", () => {
  const stored: EditLineupEntry = { id: 70, rev: 2, personId: HUNTER.id, personName: HUNTER.label, absent: true, sings: false, certainty: "CONFIRMED", instruments: [] };

  it("no is Hunter's absent show-level entry, the same entry the lineup section toggles", () => {
    const base = open();
    const no = setAbsent(base, "show", HUNTER, true);
    expect(isAbsentAt(no, "show", HUNTER.id)).toBe(true);
    expect(changesOf(base, no).map((c) => [c.key, c.edits[0].fields])).toEqual([["lu-new1", { showId: 1, personId: HUNTER.id, absent: true, sings: false, certainty: "CONFIRMED" }]]);
    // The lineup section's click on the same person takes it back: yes again, no change.
    const back = toggleAbsent(no, "show", HUNTER);
    expect(isAbsentAt(back, "show", HUNTER.id)).toBe(false);
    expect(changesOf(base, back)).toEqual([]);
    // Saying no twice is still one entry.
    expect(setAbsent(no, "show", HUNTER, true)).toBe(no);
  });

  it("yes removes a stored absent entry, and no again keeps it", () => {
    const base = open(show({}, [stored]));
    expect(isAbsentAt(base, "show", HUNTER.id)).toBe(true);
    const yes = setAbsent(base, "show", HUNTER, false);
    expect(changesOf(base, yes).map((c) => [c.kind, c.edits[0].op, c.edits[0].type])).toEqual([["removed", "delete", "LineupEntry"]]);
    expect(changesOf(base, setAbsent(yes, "show", HUNTER, true))).toEqual([]);
  });
});

describe("a draft kept before the one date box", () => {
  it("opens with the three boxes as one, and the other facts from the stored show", () => {
    const stored = open(show({ endYear: 1980, endMonth: 2, endDay: 6, timeLabel: "Late" }));
    const fields = { year: "1980", month: "2", day: "4", dateAsWritten: "", placeId: null, placeNameId: null, billedAs: "Billed", bandId: null, status: "TOOK_PLACE" };
    const old = { ...stored, show: { placeLabel: null, placeNames: [], bandLabel: null, fields } } as unknown as DraftDoc;
    const filled = fillShowFields(old, stored);
    expect(filled.show.fields).toEqual({ ...stored.show.fields, billedAs: "Billed" });
    expect(filled.show.showTypeLabel).toBe("Public performance");
    expect(fillShowFields(stored, stored)).toBe(stored);
  });

  it("opens a draft kept before the event and the place and status certainty with the stored values", () => {
    const stored = open(show({ eventName: "Test Folk Festival", eventKindId: 1, statusCertainty: "PROBABLE" }));
    const without = <T extends object>(value: T, names: string[]) => Object.fromEntries(Object.entries(value).filter(([name]) => !names.includes(name)));
    const fields = without({ ...stored.show.fields, billedAs: "Billed" }, ["eventName", "eventKindId", "placeCertainty", "statusCertainty"]);
    const old = { ...stored, show: { ...without(stored.show, ["eventKindLabel"]), fields } } as unknown as DraftDoc;
    const filled = fillShowFields(old, stored);
    expect(filled.show.fields).toEqual({ ...stored.show.fields, billedAs: "Billed" });
    expect(filled.show.eventKindLabel).toBe("festival");
  });
});

describe("a new place or band from the show's pickers (HSA-335)", () => {
  // The draft as the pickers' "+ New place" and "+ New band" leave it.
  const withNew = (doc: DraftDoc, place: string | null, band: string | null): DraftDoc => ({
    ...doc,
    show: {
      ...doc.show,
      ...(place === null ? {} : { placeLabel: place, placeNames: [{ id: NEW_RECORD_ID, label: place }] }),
      ...(band === null ? {} : { bandLabel: band }),
      fields: { ...doc.show.fields, ...(place === null ? {} : { placeId: NEW_RECORD_ID, placeNameId: NEW_RECORD_ID }), ...(band === null ? {} : { bandId: NEW_RECORD_ID }) },
    },
  });

  it("makes the place with its one name and the band first, and the show points at them", () => {
    const base = open();
    const changes = changesOf(base, withNew(base, "Invented Hall", "Invented Band"));
    expect(changes.map((c) => [c.key, c.kind, c.title])).toEqual([
      ["new-place", "new", "New place: Invented Hall"],
      ["new-band", "new", "New band: Invented Band"],
      ["show", "changed", "The show"],
    ]);
    expect(changes[0].edits).toEqual([
      { op: "create", type: "Place", ref: "new-place", fields: {} },
      { op: "create", type: "PlaceName", ref: "new-place-name", fields: { placeId: { ref: "new-place" }, name: "Invented Hall", position: 1 } },
    ]);
    expect(changes[1].edits).toEqual([{ op: "create", type: "Band", ref: "new-band", fields: { name: "Invented Band" } }]);
    expect(changes[2].edits[0].fields).toEqual({ placeId: { ref: "new-place" }, placeNameId: { ref: "new-place-name" }, bandId: { ref: "new-band" } });
    expect(changes[2].needs).toEqual(["new-place", "new-band"]);
    expect(changes[2].lines).toEqual([
      { field: "Place", before: null, after: "Invented Hall" },
      { field: "Place name", before: null, after: "Invented Hall" },
      { field: "Band", before: null, after: "Invented Band" },
    ]);
  });

  it("ticks and unticks the new records with the show change, so none is made alone", () => {
    const base = open();
    const changes = changesOf(base, withNew(base, "Invented Hall", "Invented Band"));
    expect([...toggleChange(changes, new Set(), "new-band", true)].sort()).toEqual(["new-band", "new-place", "show"]);
    expect([...toggleChange(changes, new Set(["new-band", "new-place", "show"]), "new-place", false)]).toEqual([]);
  });

  it("makes nothing for a new record the show no longer uses", () => {
    const base = open();
    const dropped = edit(withNew(base, "Invented Hall", "Invented Band"), { placeId: null, placeNameId: null, bandId: null });
    expect(changesOf(base, dropped)).toEqual([]);
    const other = edit(withNew(base, "Invented Hall", null), { placeId: 5, placeNameId: 6 });
    expect(changesOf(base, other).map((c) => c.key)).toEqual(["show"]);
  });

  it("points the draft at the stored records once the save made them", () => {
    const base = open();
    const work = withNew(base, "Invented Hall", "Invented Band");
    const saved = { ...base.show, placeLabel: "Invented Hall", placeNames: [{ id: 41, label: "Invented Hall" }], bandLabel: "Invented Band", fields: { ...base.show.fields, placeId: 40, placeNameId: 41, bandId: 42 } };
    const settled = settleNewRecords(work.show, saved);
    expect(settled.fields).toMatchObject({ placeId: 40, placeNameId: 41, bandId: 42 });
    expect(settled.placeNames).toEqual([{ id: 41, label: "Invented Hall" }]);
    expect(settleNewRecords(base.show, saved)).toBe(base.show);
  });

  it("makes a new band a bill act names in the same save; one typed name is one band (HSA-354)", () => {
    const base = open();
    const band = newBandNamed(" Invented  Openers ", newBandsInDraft(base));
    expect(band).toEqual({ id: -2, label: "Invented Openers" });
    let work = addBill(base, { kind: "band", id: band.id }, band.label, "OPENER", "CONFIRMED");
    // The same name again is the same band.
    expect(newBandNamed("invented openers", newBandsInDraft(work)).id).toBe(-2);
    const changes = changesOf(base, work);
    expect(changes.map((c) => c.key)).toEqual(["new-band-2", "bill-new1"]);
    expect(changes[0].edits).toEqual([{ op: "create", type: "Band", ref: "new-band-2", fields: { name: "Invented Openers" } }]);
    expect(changes[1].edits[0].fields).toMatchObject({ actBandId: { ref: "new-band-2" } });
    expect(changes[1].needs).toEqual(["new-band-2"]);

    // The show's own new band, named on the bill too, is one band, made once with the show.
    work = withNew(base, null, "Invented Band");
    const same = newBandNamed("Invented Band", newBandsInDraft(work));
    expect(same.id).toBe(NEW_RECORD_ID);
    const both = changesOf(base, addBill(work, { kind: "band", id: same.id }, same.label, "HEADLINER", "CONFIRMED"));
    expect(both.map((c) => c.key)).toEqual(["new-band", "show", "bill-new1"]);
    expect(both[2].edits[0].fields).toMatchObject({ actBandId: { ref: "new-band" } });
    expect([...toggleChange(both, new Set(), "bill-new1", true)].sort()).toEqual(["bill-new1", "new-band", "show"]);

    // Unticking only the bill entry also unticks the band no ticked change needs: it would save alone.
    const alone = changesOf(base, addBill(base, { kind: "band", id: -2 }, "Invented Openers", "OPENER", "CONFIRMED"));
    expect([...toggleChange(alone, new Set(["new-band-2", "bill-new1"]), "bill-new1", false)]).toEqual([]);
    // The show still needs its own band, so that one stays.
    expect([...toggleChange(both, new Set(["new-band", "show", "bill-new1"]), "bill-new1", false)].sort()).toEqual(["new-band", "show"]);

    // A set's band typed on the set (HSA-513): the set needs it; the same name on the bill is the same band.
    const withSet = addSet(base, 1);
    const setKey = withSet.sets[0].key;
    const setBand = newBandNamed("Invented Openers", newBandsInDraft(withSet));
    const onSet = patchSet(withSet, setKey, { band: setBand });
    expect(newBandNamed("invented openers", newBandsInDraft(onSet))).toEqual(setBand);
    const setChanges = changesOf(base, onSet);
    expect(setChanges.map((c) => c.key)).toEqual(["new-band-2", setKey]);
    expect(setChanges[1].edits[0].fields).toMatchObject({ bandId: { ref: "new-band-2" } });
    expect(setChanges[1].needs).toEqual(["new-band-2"]);

    // A removed act makes no band.
    expect(changesOf(base, removeBill(addBill(base, { kind: "band", id: -2 }, "Invented Openers", "OPENER", "CONFIRMED"), "bill-new1"))).toEqual([]);
  });
});
