import { describe, expect, it } from "vitest";
import { formatReadout, type LinkInfo, type ParentInfo, type ReadoutItem } from "@/lib/changes/readout";
import { storedReadoutItem } from "@/lib/changes/readout-stored";

const show: ParentInfo = { key: "Show:1", type: "Show", label: "Show 1980-11-14, WHFS-FM Studio" };
const link = (type: string, name: string, isNew = false): LinkInfo => ({ type, label: type === "Set" ? name : `${type} "${name}"`, name, isNew });
const none = { before: {}, after: {} };

function create(type: string, label: string, after: Record<string, unknown>, parent: ParentInfo | null, links: Record<string, LinkInfo> = {}): ReadoutItem {
  return { op: "create", type, label, before: null, after, links: { before: {}, after: links }, parent };
}

/** A mixed changeset: new segments and references under one show, a new work, an overwrite. */
function mixed(): ReadoutItem[] {
  return [
    create("Segment", "Hunter talks about Terrapin Station, 1980-11-14", { id: 11, setId: 5, sortKey: "a1", delivery: "SPOKEN", summary: "Hunter talks about Terrapin Station.", isPublic: true, wordsPublic: false }, show, { setId: link("Set", "1980-11-14, set 1") }),
    create("Segment", "Ripple, 1980-11-14", { id: 12, setId: 5, sortKey: "a2", workId: 7, workCertainty: "POSSIBLE", isPublic: false }, show, { setId: link("Set", "1980-11-14, set 1"), workId: link("Work", "Ripple") }),
    create("Reference", "Reference", { id: 21, fromId: 11, toId: 8, referenceKindId: 4, certainty: "PROBABLE" }, show, {
      fromId: link("Segment", "Hunter talks about Terrapin Station, 1980-11-14"),
      toId: link("Work", "Terrapin Station"),
      referenceKindId: link("ReferenceKind", "mentions"),
    }),
    create("BillEntry", "BillEntry", { id: 22, showId: 1, actBandId: 3, role: "HEADLINER", position: 1 }, show, { actBandId: link("Band", "Roadhog"), showId: link("Show", "1980-11-14") }),
    create("Person", "Person \"Walter Scott\"", { id: 30, name: "Walter Scott" }, { key: "Person:30", type: "Person", label: "Person \"Walter Scott\"" }),
    create("Note", "Note \"Check the tape\"", { id: 40, body: "Check the tape", isPublic: false }, null),
    {
      op: "update", type: "Show", label: "Show 1980-11-14, WHFS-FM Studio",
      before: { id: 1, rev: 1, timeLabel: "Early", notes: null },
      after: { id: 1, rev: 2, timeLabel: "Late", notes: "Aired live." },
      links: none, parent: show,
    },
  ];
}


describe("formatReadout", () => {
  const text = formatReadout(mixed());
  it("words who can see each record and shows no raw flags or system fields", () => {
    expect(text).toContain("who can see it: public: summary and references · words: private");
    expect(text).toContain("who can see it: not public");
    expect(text).toContain("who can see it: private note");
    for (const raw of ["isPublic", "wordsPublic", "sortKey", "rev", "setId: 5"]) expect(text).not.toContain(raw);
    expect(text).not.toContain("true");
  });

  it("says in words whether Stage talk shows new talk, and only for talk (item 216)", () => {
    expect(text).toContain("show in stage talk on the show page: no");
    expect(text.match(/show in stage talk/g)).toHaveLength(1);
    expect(text).not.toContain("onShowPage");
  });

  it("says in words when the talk flag changes", () => {
    const flag = (from: boolean, to: boolean): ReadoutItem => ({
      op: "update", type: "Segment", label: "Hunter talks about Terrapin Station, 1980-11-14",
      before: { id: 11, rev: 1, delivery: "SPOKEN", onShowPage: from }, after: { id: 11, rev: 2, delivery: "SPOKEN", onShowPage: to },
      links: none, parent: show,
    });
    expect(formatReadout([flag(true, false)])).toContain("show in stage talk on the show page: yes → no");
    expect(formatReadout([flag(false, true)])).toContain("show in stage talk on the show page: no → yes");
    expect(formatReadout([flag(true, false)])).not.toMatch(/onShowPage|true|false/);
  });
});

/** A show changed in its own group, as the change log stores it: times as ISO strings. */
function showChange(before: Record<string, unknown>, after: Record<string, unknown>): ReadoutItem {
  return { op: "update", type: "Show", label: show.label, before: { id: 1, rev: 1, ...before }, after: { id: 1, rev: 2, ...after }, links: none, parent: show };
}

describe("formatReadout: times and dates (HSA-363)", () => {
  const at = (iso: string) => `1970-01-${iso}.000Z`;

  it("words a show's time as the editor's box does: 20:00, 24:00 and 00:00", () => {
    expect(formatReadout([showChange({ scheduledTime: null }, { scheduledTime: at("01T20:00:00") })])).toContain("\n  scheduled time: added 20:00");
    expect(formatReadout([showChange({ scheduledTime: at("01T20:00:00") }, { scheduledTime: at("02T00:00:00") })])).toContain("scheduled time: 20:00 → 24:00");
    expect(formatReadout([showChange({ scheduledTime: at("01T00:00:00") }, { scheduledTime: null })])).toContain("scheduled time: removed (was 00:00)");
    // The same time as a Date, as a preview holds it before the change is stored.
    expect(formatReadout([showChange({ scheduledTime: null }, { scheduledTime: new Date(at("01T22:30:00")) })])).toContain("scheduled time: added 22:30");
  });

  it("words a citation's date as a plain date", () => {
    const cited = (citedOn: unknown): ReadoutItem => ({ op: "update", type: "Citation", label: "Citation #9", before: { id: 9, rev: 1, citedOn: null }, after: { id: 9, rev: 2, citedOn }, links: none, parent: show });
    expect(formatReadout([cited("2026-12-05T00:00:00.000Z")])).toContain("cited on: added 2026-12-05");
    expect(formatReadout([cited(new Date("2026-12-05T00:00:00.000Z"))])).toContain("cited on: added 2026-12-05");
  });

  it("words a time and a date in a deleted record's card", () => {
    const gone = (type: string, label: string, before: Record<string, unknown>): ReadoutItem => ({ op: "delete", type, label, before, after: before, links: none, parent: null });
    const text = formatReadout([
      gone("Show", "Show 1980-11-14", { id: 3, rev: 1, dateYear: 1980, dateMonth: 11, dateDay: 14, scheduledTime: at("02T00:00:00") }),
      gone("Citation", "Citation #9", { id: 9, rev: 1, place: "p. 4", citedOn: "1981-02-03T00:00:00.000Z" }),
    ]);
    expect(text).toContain("scheduled time: 24:00");
    expect(text).toContain("cited on: 1981-02-03");
    expect(text).not.toContain("T00:00:00");
  });

  it("says a changed show once: no repeat in 'look at these first', and the certainty on one marked line", () => {
    const text = formatReadout([showChange({ scheduledTime: null, scheduledTimeCertainty: "CONFIRMED" }, { scheduledTime: at("01T20:00:00"), scheduledTimeCertainty: "PROBABLE" })]);
    expect(text).toBe(
      ["Changed 1 show.", "", "Nothing unusual.", "", show.label, "  scheduled time: added 20:00", "  scheduled time certainty: confirmed → probable  (not confirmed)"].join("\n"),
    );
  });
});

describe("storedReadoutItem", () => {
  it("builds the same text from a stored item as from the preview item", () => {
    const [item] = mixed();
    const stored = storedReadoutItem({ type: item.type, label: item.label, action: "CREATE", before: null, after: item.after, detail: { links: item.links, parent: item.parent } });
    expect(formatReadout([stored])).toBe(formatReadout([item]));
  });
});
