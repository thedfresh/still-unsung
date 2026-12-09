import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseRecordingsFile } from "../../scripts/recordings/import-plan";
import { fixtureImport } from "../support/fixture-import";

// HSA-465: the whole legacy import with a small invented recordings file. The fixture has an early
// and a late show on 1999-01-02 and one show on each of 1991-07-07, 1992-01-01 and 1993-04-04. Invented items only.
const run = fixtureImport();
const prisma = run.prisma;

const base = {
  nameDate: null,
  timeOfDay: null,
  coversSeveralShows: false,
  title: null,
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
};

const FILE = parseRecordingsFile({
  credit: "Invented credit.",
  collectionCount: 8,
  items: [
    { ...base, identifier: "rh1980-03-04.test.sbd.1", collection: "RobertHunter", date: "1991-07-07", type: "SBD", source: "Invented source text", tapers: ["Invented Taper"], taper: "Invented Taper", shnId: "900001" },
    { ...base, identifier: "rh1980-03-04.test.sbd.1.24", collection: "RobertHunter", date: "1991-07-07", type: "SBD", copyOf: "rh1980-03-04.test.sbd.1", bitDepth: 24, shnId: "900002" },
    { ...base, identifier: "rh1999-01-02.early", collection: "RobertHunter", date: "1999-01-02", type: "Aud", timeOfDay: "early", shnId: "900003" },
    { ...base, identifier: "rh1999-01-02.unmarked", collection: "RobertHunter", date: "1999-01-02", type: "Aud" },
    { ...base, identifier: "rh1950-01-01.nowhere", collection: "RobertHunter", date: "1950-01-01", type: "FM" },
    { ...base, identifier: "dino1980-03-04.test", collection: "Dinosaurs", date: "1991-07-07", type: "Aud" },
    { ...base, identifier: "rh1993-03-03.shared.a", collection: "RobertHunter", date: "1993-04-04", type: "Matrix",shnId: "900004", nameDate: "1993-03-09" },
    { ...base, identifier: "rh1993-04-04.shared.b", collection: "RobertHunter", date: "1992-01-01", type: "Video", shnId: "900004" },
  ],
  excluded: [{ identifier: "rh1980-03-04.dup", date: "1991-07-07", reason: "duplicate upload" }],
  undecidedPairs: [],
  sharedShnIds: [{ shnId: "900004", identifiers: ["rh1993-03-03.shared.a", "rh1993-04-04.shared.b"] }],
});

beforeAll(async () => {
  await run.run({ recordings: FILE });
}, 60_000);

afterAll(() => run.end());

const recordingOf = (identifier: string) =>
  prisma.recording.findFirstOrThrow({
    where: { legacyId: `archive:${identifier}` },
    select: { source: true, recommended: true, showPlayer: true, recordingType: { select: { name: true } }, taper: { select: { name: true } }, show: { select: { dateYear: true, dateMonth: true, dateDay: true } } },
  });
const linksOf = async (identifier: string) => {
  const id = (await prisma.recording.findFirstOrThrow({ where: { legacyId: `archive:${identifier}` }, select: { id: true } })).id;
  const rows = await prisma.externalId.findMany({ where: { entityId: id }, orderBy: { id: "asc" }, select: { value: true, linkSystem: { select: { name: true } } } });
  return rows.map((row) => `${row.linkSystem.name}:${row.value}`);
};

describe("legacy import: recordings from the archive items (HSA-465)", () => {
  it("makes one recording of a 16-bit and 24-bit pair, with its source, type, taper and both links", async () => {
    const recording = await recordingOf("rh1980-03-04.test.sbd.1");
    expect(recording).toMatchObject({ source: "Invented source text", recordingType: { name: "SBD" }, taper: { name: "Invented Taper" }, show: { dateYear: 1991 } });
    expect(await linksOf("rh1980-03-04.test.sbd.1")).toEqual([
      "Live Music Archive:rh1980-03-04.test.sbd.1",
      "Live Music Archive:rh1980-03-04.test.sbd.1.24",
      "EtreeDB:900001",
      "EtreeDB:900002",
    ]);
    expect(await prisma.recording.count({ where: { legacyId: "archive:rh1980-03-04.test.sbd.1.24" } })).toBe(0);
  });

  it("leaves the recommended flag and the show player flag false", async () => {
    expect(await prisma.recording.count({ where: { OR: [{ recommended: true }, { showPlayer: true }] } })).toBe(0);
  });

  it("places a marked item on its show of a two-show date, and lists an unmarked one", async () => {
    const early = await prisma.recording.findFirstOrThrow({ where: { legacyId: "archive:rh1999-01-02.early" }, select: { show: { select: { timeLabel: true } } } });
    expect(early.show.timeLabel?.toLowerCase()).toContain("early");
    expect(await prisma.recording.count({ where: { legacyId: "archive:rh1999-01-02.unmarked" } })).toBe(0);
    const report = await run.output("report.md");
    expect(report).toContain("rh1999-01-02.unmarked");
    expect(report).toContain("rh1950-01-01.nowhere");
  });

  it("makes no etree link for a shared number, lists the name date, and makes nothing for an excluded or Dinosaurs-only item", async () => {
    expect(await prisma.recording.count({ where: { legacyId: "archive:rh1993-03-03.shared.a" } })).toBe(1);
    expect(await linksOf("rh1993-03-03.shared.a")).toEqual(["Live Music Archive:rh1993-03-03.shared.a"]);
    expect(await prisma.recording.count({ where: { legacyId: { in: ["archive:rh1980-03-04.dup", "archive:dino1980-03-04.test", "archive:rh1950-01-01.nowhere"] } } })).toBe(0);
    const report = await run.output("report.md");
    expect(report).toContain("rh1993-03-03.shared.a: dated 1993-04-04, the name says 1993-03-09");
    expect(report).not.toContain("dino1980-03-04.test");
    expect(report).not.toContain("rh1980-03-04.dup");
  });
});
