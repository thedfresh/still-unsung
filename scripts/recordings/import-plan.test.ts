import { describe, expect, it } from "vitest";
import type { ArchiveItemEntry, RecordingsFile } from "./archive-items.ts";
import { parseRecordingsFile, planRecordings, timeOfDayOfLabel, type ShowForItems } from "./import-plan.ts";

// HSA-465: which item becomes which recording. Invented items and shows; no network, no database.

const item = (identifier: string, patch: Partial<ArchiveItemEntry> = {}): ArchiveItemEntry => ({
  identifier,
  collection: "RobertHunter",
  date: "2001-02-03",
  nameDate: null,
  timeOfDay: null,
  coversSeveralShows: false,
  shows: [],
  title: null,
  type: "SBD",
  taper: null,
  tapers: [],
  transferrer: null,
  source: null,
  shnId: null,
  bitDepth: 16,
  copyOf: null,
  lengthSeconds: null,
  inRelisten: true,
  addedDate: null,
  corrected: [],
  note: null,
  ...patch,
});

const file = (items: ArchiveItemEntry[], patch: Partial<RecordingsFile> = {}): RecordingsFile => ({
  credit: "invented",
  collectionCount: items.length,
  items,
  excluded: [],
  undecidedPairs: [],
  sharedShnIds: [],
  ...patch,
});

const show = (id: number, date: string, patch: Partial<ShowForItems> = {}): ShowForItems => ({ id, legacyId: `events:${id}`, date, timeOfDay: null, dinosaurs: false, guest: false, ...patch });

describe("planRecordings", () => {
  it("makes one recording of a show for an item on its date", () => {
    const plan = planRecordings(file([item("a1", { source: "Invented source", tapers: ["Test Taper"] })]), [show(1, "2001-02-03")]);
    expect(plan.recordings).toEqual([{ showId: 1, collection: "RobertHunter", identifiers: ["a1"], type: "SBD", source: "Invented source", tapers: ["Test Taper"], shnIds: [] }]);
  });

  it("holds the 16-bit and the 24-bit item of one source as one recording with two links", () => {
    const items = [item("a1", { shnId: "111" }), item("a1.24", { bitDepth: 24, copyOf: "a1", shnId: "222" })];
    const plan = planRecordings(file(items), [show(1, "2001-02-03")]);
    expect(plan.recordings).toHaveLength(1);
    expect(plan.recordings[0]).toMatchObject({ identifiers: ["a1", "a1.24"], shnIds: ["111", "222"] });
  });

  it("makes a recording of a copy whose main item is not in the file", () => {
    const plan = planRecordings(file([item("b.24", { copyOf: "gone" })]), [show(1, "2001-02-03")]);
    expect(plan.recordings.map((r) => r.identifiers)).toEqual([["b.24"]]);
  });

  it("makes no etree link for a number that more than one item gives", () => {
    const items = [item("a1", { shnId: "555" }), item("a2", { shnId: "555", date: "2001-02-04" }), item("a3", { shnId: "777", date: "2001-02-05" })];
    const shows = [show(1, "2001-02-03"), show(2, "2001-02-04"), show(3, "2001-02-05")];
    const plan = planRecordings(file(items, { sharedShnIds: [{ shnId: "555", identifiers: ["a1", "a2"] }] }), shows);
    expect(plan.recordings.map((r) => r.shnIds)).toEqual([[], [], ["777"]]);
  });

  it("lists a Robert Hunter item that matches no show, and makes nothing", () => {
    const plan = planRecordings(file([item("a1", { date: "1999-09-09" })]), [show(1, "2001-02-03")]);
    expect(plan.recordings).toEqual([]);
    expect(plan.noShow.map((i) => i.identifier)).toEqual(["a1"]);
  });

  it("picks the show of a two-show date by early or late", () => {
    const shows = [show(1, "2001-02-03", { timeOfDay: "early" }), show(2, "2001-02-03", { timeOfDay: "late" })];
    const plan = planRecordings(file([item("a1", { timeOfDay: "late" }), item("a2", { timeOfDay: "early" })]), shows);
    expect(plan.recordings.map((r) => r.showId)).toEqual([2, 1]);
  });

  it("lists an unmarked item on a two-show date, and makes nothing", () => {
    const shows = [show(1, "2001-02-03", { timeOfDay: "early" }), show(2, "2001-02-03", { timeOfDay: "late" })];
    const plan = planRecordings(file([item("a1")]), shows);
    expect(plan.recordings).toEqual([]);
    expect(plan.unplaced.map((entry) => entry.item.identifier)).toEqual(["a1"]);
  });

  it("makes one recording on each show of the night for an item that covers both", () => {
    const shows = [show(1, "2001-02-03", { timeOfDay: "early" }), show(2, "2001-02-03", { timeOfDay: "late" }), show(3, "2001-02-03", { dinosaurs: true })];
    const items = [item("a1", { coversSeveralShows: true, shnId: "111" }), item("a1.24", { bitDepth: 24, copyOf: "a1" })];
    const plan = planRecordings(file(items), shows);
    expect(plan.recordings.map((r) => [r.showId, r.identifiers, r.shnIds])).toEqual([
      [1, ["a1", "a1.24"], ["111"]],
      [2, ["a1", "a1.24"], ["111"]],
    ]);
    expect(plan.unplaced).toEqual([]);
  });

  it("attaches an item that names its shows to exactly those shows (two of a three-show night)", () => {
    const shows = [show(1, "2001-02-03", { timeOfDay: "early" }), show(2, "2001-02-03", { timeOfDay: "late" }), show(3, "2001-02-03")];
    const plan = planRecordings(file([item("a1", { shows: ["events:2", "events:3"], timeOfDay: "early" })]), shows);
    expect(plan.recordings.map((r) => r.showId)).toEqual([2, 3]);
  });

  it("lists an item that names a show not on its date, and makes nothing", () => {
    const plan = planRecordings(file([item("a1", { shows: ["events:1", "events:9"] })]), [show(1, "2001-02-03"), show(9, "2001-02-04")]);
    expect(plan.recordings).toEqual([]);
    expect(plan.unplaced.map((u) => u.reason)).toEqual(["the item names 2 shows, and 1 of them are on its date"]);
  });

  it("gives a Robert Hunter item Hunter's own show, not another band's show of the night", () => {
    const shows = [
      show(1, "2001-02-03", { timeOfDay: "early" }),
      show(2, "2001-02-03", { timeOfDay: "early", guest: true }),
      show(3, "2001-02-03", { timeOfDay: "late" }),
      show(4, "2001-02-03", { timeOfDay: "late", guest: true }),
    ];
    const plan = planRecordings(file([item("a1", { timeOfDay: "early" }), item("a2", { timeOfDay: "late" })]), shows);
    expect(plan.recordings.map((r) => r.showId)).toEqual([1, 3]);
  });

  it("gives a Robert Hunter item a guest appearance when Hunter has no show of his own that night", () => {
    const plan = planRecordings(file([item("a1")]), [show(1, "2001-02-03", { guest: true })]);
    expect(plan.recordings.map((r) => r.showId)).toEqual([1]);
  });

  it("never gives a Robert Hunter item the Dinosaurs show of its date", () => {
    const shows = [show(1, "2001-02-03", { dinosaurs: true })];
    const plan = planRecordings(file([item("a1")]), shows);
    expect(plan.recordings).toEqual([]);
    expect(plan.noShow).toHaveLength(1);
  });

  it("gives a Robert Hunter item the Dinosaurs show its correction names", () => {
    const shows = [show(1, "2001-02-03", { dinosaurs: true })];
    const plan = planRecordings(file([item("a1", { shows: ["events:1"] })]), shows);
    expect(plan.recordings.map((r) => r.showId)).toEqual([1]);
    expect(plan.noShow).toEqual([]);
  });

  it("gives a Dinosaurs item only the Dinosaurs show, and lists it nowhere otherwise", () => {
    const items = [item("d1", { collection: "Dinosaurs" }), item("d2", { collection: "Dinosaurs", date: "2001-02-04" })];
    const shows = [show(1, "2001-02-03"), show(2, "2001-02-03", { dinosaurs: true }), show(3, "2001-02-04")];
    const plan = planRecordings(file(items), shows);
    expect(plan.recordings.map((r) => [r.identifiers[0], r.showId])).toEqual([["d1", 2]]);
    expect(plan.noShow).toEqual([]);
    expect(plan.unplaced).toEqual([]);
  });

  it("lists an item whose name gives another date", () => {
    const plan = planRecordings(file([item("a1", { nameDate: "2001-02-09" })]), [show(1, "2001-02-03")]);
    expect(plan.recordings).toHaveLength(1);
    expect(plan.nameDate.map((i) => i.identifier)).toEqual(["a1"]);
  });
});

describe("timeOfDayOfLabel", () => {
  it("reads early and late, whatever the case", () => {
    expect([timeOfDayOfLabel("Early"), timeOfDayOfLabel("late show"), timeOfDayOfLabel("8:00"), timeOfDayOfLabel(null)]).toEqual(["early", "late", null, null]);
  });
});

describe("parseRecordingsFile", () => {
  it("refuses a file with no items", () => {
    expect(() => parseRecordingsFile({ nothing: true })).toThrow(/not a recordings file/);
  });

  it("reads an item with no shows list as naming none", () => {
    const parsed = parseRecordingsFile({ items: [{ identifier: "a1", collection: "RobertHunter", date: "2001-02-03" }], sharedShnIds: [] });
    expect(parsed.items[0].shows).toEqual([]);
  });
});
