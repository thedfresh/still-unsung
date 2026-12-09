import { describe, expect, it } from "vitest";
import { bitDepthOf, buildFile, datesOf, shnIdOf, tapersOf, timeOfDayFrom, type RawItem } from "./archive-items.ts";

// Invented items: the names follow the archive's patterns, the values are made up.
const raw = (identifier: string, over: Partial<RawItem["archive"]> = {}, relisten?: RawItem["relisten"], collection = "RobertHunter"): RawItem => ({
  identifier,
  collection,
  archive: { date: "1990-01-02", ...over },
  relisten,
});

describe("one item's values", () => {
  it("takes the shn ID from the one all-digit part of the name", () => {
    expect(shnIdOf("xx1990-01-02.12345.sbd.flac16")).toBe("12345");
    expect(shnIdOf("xx1990-01-02.aud.mic300.54321")).toBe("54321");
    expect(shnIdOf("xx1990-01-02.sbd.flac1644")).toBeNull();
    expect(shnIdOf("XX1990-01-02")).toBeNull();
    expect(shnIdOf("xx1990-01-02.12345.sbd.flac.2496")).toBe("12345");
    expect(shnIdOf("xx1990-01-02.fm.012345")).toBe("12345");
  });

  it("drops a filler 01 where the name has 00, and keeps a name date that differs", () => {
    expect(datesOf("xx1990-00-00.studio", "1990-01-01")).toEqual({ date: "1990", nameDate: null });
    expect(datesOf("xx1990-03-00.talk", "1990-03-01")).toEqual({ date: "1990-03", nameDate: null });
    expect(datesOf("xx1990-00-00.aud", "1990-10-00")).toEqual({ date: "1990-10", nameDate: null });
    expect(datesOf("xx1990-11-24.sbd", "1990-10-24")).toEqual({ date: "1990-10-24", nameDate: "1990-11-24" });
    expect(datesOf("xx1990-08-xx.sbd", "1990-08-19")).toEqual({ date: "1990-08-19", nameDate: null });
  });

  it("names the people in a taper text, and none for a placeholder", () => {
    expect(tapersOf("Pat Doe and Sam Roe")).toEqual(["Pat Doe", "Sam Roe"]);
    expect(tapersOf("Pat Doe & Sam Roe")).toEqual(["Pat Doe", "Sam Roe"]);
    expect(tapersOf("Unknown (copy via Pat Doe)")).toEqual([]);
    expect(tapersOf("Various")).toEqual([]);
    expect(tapersOf("Pat Doe (SBD); Sam Roe (AUD)")).toEqual([]);
  });

  it("reads 16 or 24 bits from Relisten, then the name, then the formats", () => {
    expect(bitDepthOf("xx.flac16", "Flac24Bit")).toBe(24);
    expect(bitDepthOf("xx.sbd.flac2496")).toBe(24);
    expect(bitDepthOf("xx.sbd.flac1648")).toBe(16);
    expect(bitDepthOf("xx.sbd", undefined, ["24bit Flac"])).toBe(24);
    expect(bitDepthOf("xx.sbd")).toBeNull();
  });

  it("marks early or late, and neither when the name names both", () => {
    expect(timeOfDayFrom("xx1990-01-02.early.111.sbd")).toEqual({ timeOfDay: "early", coversSeveralShows: false });
    expect(timeOfDayFrom("xx1990-01-02.222.earlyshow.aud")).toEqual({ timeOfDay: "early", coversSeveralShows: false });
    expect(timeOfDayFrom("xx1990-01-02.sbd.late")).toEqual({ timeOfDay: "late", coversSeveralShows: false });
    expect(timeOfDayFrom("xx1990-01-02.pre-early-late.aud")).toEqual({ timeOfDay: null, coversSeveralShows: true });
  });
});

describe("the file", () => {
  it("pairs a 24-bit copy with the 16-bit item of the same lineage", () => {
    const lineage = "Board > reel master > DAT > CD";
    const file = buildFile(
      [
        raw("xx1990-01-02.20001.sbd.flac24", { lineage, source: "Soundbaord" }, { flac_type: "Flac24Bit", is_soundboard: true }),
        raw("xx1990-01-02.20002.sbd.flac16", { lineage, source: "Sounfboard" }, { flac_type: "Flac16Bit", is_soundboard: true }),
        raw("xx1990-01-02.aud.30003", { lineage: "Mics > cassette" }),
      ],
      3,
    );
    const by = new Map(file.items.map((item) => [item.identifier, item]));
    expect(by.get("xx1990-01-02.20001.sbd.flac24")?.copyOf).toBe("xx1990-01-02.20002.sbd.flac16");
    expect(by.get("xx1990-01-02.20002.sbd.flac16")?.copyOf).toBeNull();
    expect(by.get("xx1990-01-02.aud.30003")?.type).toBe("Aud");
    expect(file.undecidedPairs).toEqual([]);
  });

  it("pairs by name stem or consecutive shn IDs when the running times agree", () => {
    const file = buildFile(
      [
        raw("xx1990-01-02.sbd.doe.50001.flac16", { lineage: "Tape > 16/44" }, { duration: 5000 }),
        raw("xx1990-01-02.sbd.doe.50002.flac2496", { lineage: "Tape > 24/96" }, { duration: 5010 }),
        raw("xx1990-01-02.sbd.roe.60001.flac16", { lineage: "Reel > A" }, { duration: 4000 }),
        raw("xx1990-01-02.sbd.roe.cx.60002.flac24", { lineage: "Reel > B" }, { duration: 4001 }),
        raw("xx1990-01-02.aud.flac16", { lineage: "Mics > A" }, { duration: 3000 }),
        raw("xx1990-01-02.aud.flac24", { lineage: "Mics > B" }, { duration: 2000 }),
        raw("xx1990-01-02.mtx.zed.70001.flac2496", { lineage: "see text file" }, { duration: 6000 }),
        raw("xx1990-01-02.mtx.zed.70004.flac1644", { lineage: "see text file" }, { duration: 6001 }),
        raw("xx1990-01-02.surround.zed.70005.flac16", { lineage: "see text file" }, { duration: 6001 }),
      ],
      9,
    );
    const copyOf = Object.fromEntries(file.items.map((item) => [item.identifier, item.copyOf]));
    expect(copyOf["xx1990-01-02.sbd.doe.50002.flac2496"]).toBe("xx1990-01-02.sbd.doe.50001.flac16");
    expect(copyOf["xx1990-01-02.sbd.roe.cx.60002.flac24"]).toBe("xx1990-01-02.sbd.roe.60001.flac16");
    expect(copyOf["xx1990-01-02.aud.flac24"]).toBeNull();
    expect(copyOf["xx1990-01-02.mtx.zed.70001.flac2496"]).toBe("xx1990-01-02.mtx.zed.70004.flac1644");
  });

  it("lists 16-bit and 24-bit items it cannot pair, and never pairs across early and late", () => {
    const file = buildFile(
      [
        raw("xx1990-01-02.early.sbd.flac24", { lineage: "Board > A", taper: "Pat Doe" }),
        raw("xx1990-01-02.late.sbd.flac16", { lineage: "Board > A", taper: "Pat Doe" }),
        raw("xx1990-01-03.sbd.flac24", { date: "1990-01-03", lineage: "Board > B" }),
        raw("xx1990-01-03.aud.flac16", { date: "1990-01-03", lineage: "Mics > C" }),
      ],
      4,
    );
    expect(file.items.every((item) => item.copyOf === null)).toBe(true);
    expect(file.undecidedPairs).toEqual([
      { date: "1990-01-03", timeOfDay: null, identifiers: ["xx1990-01-03.aud.flac16", "xx1990-01-03.sbd.flac24"], reason: expect.any(String) },
    ]);
  });

  it("keeps the source but not the lineage, prefers Relisten, and sorts by date", () => {
    const file = buildFile(
      [
        raw("xx1990-01-05.40004", { date: "1990-01-05", source: "AUD", lineage: "old text" }, { source: "AUD", lineage: "Mics > DAT", taper: "PAT DOE" }),
        raw("xx1990-01-04.40004", { date: "1990-01-04" }),
      ],
      2,
    );
    expect(file.items.map((item) => item.date)).toEqual(["1990-01-04", "1990-01-05"]);
    expect(file.items[1]).toMatchObject({ source: "AUD", taper: "Pat Doe", inRelisten: true });
    expect(file.items[1]).not.toHaveProperty("lineage");
    expect(file.items[0].source).toBeNull();
    expect(file.sharedShnIds).toEqual([{ shnId: "40004", identifiers: ["xx1990-01-04.40004", "xx1990-01-05.40004"] }]);
  });

  it("applies the user's corrections, keeps excluded items out, and refuses a correction for an unknown item", () => {
    const raws = [
      raw("xx1990-01-02.2345.mtx", { taper: "Pat Doe" }),
      raw("xx1990-01-02.12345.aud.old", { lineage: "Mics > cassette > CD > flac" }),
      raw("xx1990-01-02.12345.aud.new", { lineage: "Mics > cassette > DAT > flac" }),
    ];
    const file = buildFile(raws, 3, {
      "xx1990-01-02.2345.mtx": { shnId: "12346", taper: "Pat Doe and Sam Roe", type: "Matrix", source: " " },
      "xx1990-01-02.12345.aud.old": { exclude: true, note: "the newer upload corrects it" },
      _checked: ["xx1990-01-02.12345.aud.new"],
    });
    expect(file.items.map((item) => item.identifier)).toEqual(["xx1990-01-02.12345.aud.new", "xx1990-01-02.2345.mtx"]);
    expect(file.items[1]).toMatchObject({ shnId: "12346", type: "Matrix", tapers: ["Pat Doe", "Sam Roe"], source: null, corrected: ["shnId", "type", "taper", "source"] });
    expect(file.excluded).toEqual([{ identifier: "xx1990-01-02.12345.aud.old", date: "1990-01-02", reason: "the newer upload corrects it" }]);
    expect(file.sharedShnIds).toEqual([]);
    expect(() => buildFile(raws, 3, { "xx1999-09-09.nope": { exclude: true } })).toThrow(/xx1999-09-09.nope/);
  });

  it("pairs by the archive's taper even when the user corrects it", () => {
    const raws = [
      raw("xx1990-01-02.mics.11111.flac16", { taper: "Pat Doe", lineage: "Mics > DAT > CD" }, { duration: 5000 }),
      raw("xx1990-01-02.mics.cp4.22222.flac2496", { taper: "Pat Doe", lineage: "Mics > DAT > 24/96" }, { duration: 5010 }),
    ];
    const file = buildFile(raws, 2, { "xx1990-01-02.mics.11111.flac16": { taper: "" }, "xx1990-01-02.mics.cp4.22222.flac2496": { taper: "" } });
    expect(file.items.find((i) => i.bitDepth === 24)).toMatchObject({ copyOf: "xx1990-01-02.mics.11111.flac16", taper: null });
  });

  it("keeps each item's collection and never pairs copies across collections", () => {
    const file = buildFile(
      [
        raw("xx1990-01-02.sbd.doe.80001.flac16", { lineage: "Board > reel > DAT > CD" }, { duration: 5000 }),
        raw("yy1990-01-02.sbd.doe.80002.flac24", { lineage: "Board > reel > DAT > CD" }, { duration: 5000 }, "Dinosaurs"),
      ],
      2,
    );
    expect(file.items.map((item) => [item.collection, item.copyOf])).toEqual([
      ["RobertHunter", null],
      ["Dinosaurs", null],
    ]);
  });

  it("marks an item that covers both shows of the night when the user says so", () => {
    const file = buildFile([raw("xx1990-01-02.aud.40001"), raw("xx1990-01-02.late.sbd.40002")], 2, {
      "xx1990-01-02.aud.40001": { timeOfDay: "both" },
      "xx1990-01-02.late.sbd.40002": { timeOfDay: "" },
    });
    expect(file.items.map((item) => [item.timeOfDay, item.coversSeveralShows])).toEqual([
      [null, true],
      [null, false],
    ]);
  });

  it("keeps the shows the user names for an item", () => {
    const file = buildFile([raw("xx1990-01-02.aud.40001")], 1, { "xx1990-01-02.aud.40001": { shows: ["events:2", " events:3 ", ""] } });
    expect(file.items[0].shows).toEqual(["events:2", "events:3"]);
    expect(file.items[0].corrected).toEqual(["shows"]);
  });
});
