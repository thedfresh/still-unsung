import { readFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolve } from "@/lib/data/addresses";
import { countedShowIds } from "@/lib/data/counting";
import { listShows } from "@/lib/data/shows/list";
import { fixtureImport } from "../support/fixture-import";

// Runs the whole legacy import against a small invented copy of the old database (a schema of
// the test database) and checks each mapping rule on the result. No production data.
const run = fixtureImport();
const prisma = run.prisma;
let outputDir = "";
let unaccounted = -1;
let unmatchedFixes = -1;

beforeAll(async () => {
  // No IMPORT_LYRICS_FILE: the lyrics step makes nothing (HSA-396).
  const result = await run.run({ importRules: "Invented import rules for the test." });
  outputDir = run.outputDir();
  unaccounted = result.unaccounted;
  unmatchedFixes = result.unmatchedFixes;
}, 60_000);

afterAll(() => run.end());

const byLegacy = <T extends { legacyId: string | null }>(rows: T[], id: string): T => {
  const row = rows.find((r) => r.legacyId === id);
  if (!row) throw new Error(`No row with legacyId ${id}`);
  return row;
};

describe("legacy import: accounting", () => {
  it("accounts for every old row", () => {
    expect(unaccounted).toBe(0);
  });

  it("reports a reviewed fix that matched nothing, and not one that applied (HSA-205)", async () => {
    const json = JSON.parse(await readFile(path.join(outputDir, "report.json"), "utf8")) as { unmatchedFixes: string[] };
    // Segment fix 9 applies; 999 names a performance the old data does not have.
    expect(json.unmatchedFixes).toContain("SEGMENT_FIXES 999");
    expect(json.unmatchedFixes).not.toContain("SEGMENT_FIXES 9");
    // The HSA-328 entries applied; one whose song was not migrated makes no segment and is reported.
    for (const id of [15, 16, 17, 18, 19, 20, 21, 22, 23]) expect(json.unmatchedFixes).not.toContain(`SEGMENT_FIXES ${id}`);
    expect(json.unmatchedFixes).not.toContain("CREDIT_CITATIONS 1");
    expect(json.unmatchedFixes).toContain("SEGMENT_FIXES 24");
    // An entry the import walks through counts as used when its record is found (HSA-297).
    expect(json.unmatchedFixes).not.toContain("OLD_ADDRESSES /shows/e23-old");
    expect(unmatchedFixes).toBe(json.unmatchedFixes.length);
    const report = await readFile(path.join(outputDir, "report.md"), "utf8");
    expect(report).toContain("Reviewed fixes that matched nothing");
  });

  it("writes the agent import rules page from the rules file, private (HSA-219)", async () => {
    const page = await prisma.guidePage.findUniqueOrThrow({ where: { slug: "agent-import-rules" }, include: { entity: true } });
    expect(page.body).toBe("Invented import rules for the test.");
    expect(page.entity.isPublic).toBe(false);
    const report = await readFile(path.join(outputDir, "report.md"), "utf8");
    expect(report).toContain("created, from IMPORT_RULES_FILE");
    expect(report).not.toContain("Invented import rules");
  });
});

describe("legacy import: lyric texts", () => {
  it("makes no passage, version or place when IMPORT_LYRICS_FILE is not set, and says so (HSA-396)", async () => {
    expect(await prisma.passage.count()).toBe(0);
    expect(await prisma.version.count()).toBe(0);
    expect(await prisma.versionPassage.count()).toBe(0);
    expect(await prisma.work.count({ where: { legacyId: { startsWith: "lyrics-file:" } } })).toBe(0);
    const report = await readFile(path.join(outputDir, "report.md"), "utf8");
    expect(report).toContain("Nothing imported: IMPORT_LYRICS_FILE is not set.");
  });
});

describe("legacy import: shows", () => {

  it("puts each event's name, as billed without its year, and its kind on its shows, and makes no show group (item 147)", async () => {
    const shows = await prisma.show.findMany({ select: { legacyId: true, eventName: true, eventKind: { select: { name: true } } } });
    const event = (id: string) => {
      const show = byLegacy(shows, id);
      return [show.eventName, show.eventKind?.name ?? null];
    };
    expect(event("events:10")).toEqual(["Test Rally", "rally"]);
    // A billed name given in the reviewed list wins; both shows of the edition carry it.
    expect(event("events:11")).toEqual(["Test Reunion: A Family Gathering", "festival"]);
    expect(event("events:12")).toEqual(["Test Reunion: A Family Gathering", "festival"]);
    // From a venue's festival context: one with another kind, one renamed.
    expect(event("events:19")).toEqual(["Songwriters Hall of Fame", "ceremony"]);
    expect(event("events:21")).toEqual(["Fête des Leus", "festival"]);
    expect(event("events:1")).toEqual([null, null]);
    const [tables] = await prisma.$queryRaw<{ groups: string | null }[]>`SELECT to_regclass('show_groups')::text AS groups`;
    expect(tables.groups).toBeNull();
  });

  it("puts an edition's lineup on its one show with the show's own act, after a text bill, never on an edition of several shows (items 82, 145a)", async () => {
    const shows = await prisma.show.findMany({ select: { id: true, legacyId: true, bandId: true } });
    const bill = async (id: string) => {
      const rows = await prisma.billEntry.findMany({
        where: { showId: byLegacy(shows, id).id },
        orderBy: { position: "asc" },
        select: { position: true, role: true, actBandId: true, actBand: { select: { name: true } }, actPerson: { select: { name: true } } },
      });
      return rows.map((row) => ({ position: row.position, role: row.role, band: row.actBandId, act: row.actBand?.name ?? row.actPerson?.name }));
    };
    const rally = byLegacy(shows, "events:10");
    expect(await bill("events:10")).toEqual([
      { position: 1, role: "CO_BILL", band: null, act: "Test Cobill Singer" },
      { position: 2, role: "CO_BILL", band: rally.bandId, act: "Test Band" },
    ]);
    // The billing text made the first two rows; the edition adds only the act they lack.
    const fair = await bill("events:14");
    expect(fair.map((row) => [row.position, row.role, row.act])).toEqual([
      [1, "HEADLINER", "Jerry Garcia Band"],
      [2, "OPENER", expect.any(String)],
      [3, "CO_BILL", "Test Cobill Singer"],
    ]);
    expect(await bill("events:11")).toEqual([]);
    expect(await bill("events:12")).toEqual([]);
    const report = await readFile(path.join(outputDir, "report.md"), "utf8");
    expect(report).toContain("Test Reunion 1993: 2 show(s)");
  });

  it("maps the uncertain flags to certainty", async () => {
    const show = byLegacy(await prisma.show.findMany(), "events:3");
    expect(show).toMatchObject({ placeCertainty: "POSSIBLE", hunterParticipationCertainty: "POSSIBLE" });
  });

  it("applies the reviewed show certainties and takes the show off list 15 (item 129)", async () => {
    // The old flags gave status and date "possible"; the reviewed list moves the doubt to the date.
    const show = byLegacy(await prisma.show.findMany(), "events:3");
    expect(show).toMatchObject({ statusCertainty: "CONFIRMED", dateCertainty: "PROBABLE" });
    const list15 = async (): Promise<string[]> =>
      (JSON.parse(await readFile(path.join(outputDir, "proposals", "15-old-uncertain-flags.json"), "utf8")).rows as Array<{ legacyId: string }>).map((r) => r.legacyId);
    expect(await list15()).not.toContain("events:3");
  });

  it("applies a reviewed work certainty and played certainty to a segment (items 126, 129)", async () => {
    const segment = byLegacy(await prisma.segment.findMany(), "performances:13");
    expect(segment).toMatchObject({ workCertainty: "CONFIRMED", playedCertainty: "PROBABLE" });
    const list15 = async (): Promise<string[]> =>
      (JSON.parse(await readFile(path.join(outputDir, "proposals", "15-old-uncertain-flags.json"), "utf8")).rows as Array<{ legacyId: string }>).map((r) => r.legacyId);
    expect(await list15()).not.toContain("performances:13");
  });

  describe("segment fixes from the note review (HSA-328)", () => {
    const noteRows = async (legacyId: string) =>
      (await prisma.note.findMany({ where: { attachments: { some: { entityId: byLegacy(await prisma.segment.findMany(), legacyId).id } } }, orderBy: { id: "asc" } })).map((n) => [n.body, n.isPublic]);

    it("dropNote: the named old note fields make no note", async () => {
      expect(await noteRows("performances:15")).toEqual([]);
    });

    it("dropNote public: keeps the expanded note and the private note", async () => {
      expect(await noteRows("performances:22")).toEqual([["Expanded note to keep", true], ["Private note to keep", false]]);
    });

    it("dropNote public on the portion note: the extent follows the original text, no portion or note is written", async () => {
      const segment = byLegacy(await prisma.segment.findMany(), "performances:23");
      expect(segment).toMatchObject({ extent: "PARTIAL", portionNote: null });
      expect(await noteRows("performances:23")).toEqual([]);
    });

    it("notePublic: the old private note is written as a public note", async () => {
      expect(await noteRows("performances:16")).toEqual([["Private note to publish", true]]);
    });

    it("privateNote: adds a private note to the segment", async () => {
      expect(await noteRows("performances:17")).toEqual([["Curator remark.", false]]);
    });

    it("extent: replaces the extent the old flags give", async () => {
      const segments = await prisma.segment.findMany();
      expect(byLegacy(segments, "performances:18").extent).toBe("FRAGMENT");
    });

    it("work: the segment is of another work, even when its song was not migrated", async () => {
      const segments = await prisma.segment.findMany();
      const beta = await prisma.work.findFirstOrThrow({ where: { legacyId: "songs:2" } });
      const air = await prisma.work.findFirstOrThrow({ where: { title: "Test Air" } });
      expect(byLegacy(segments, "performances:19").workId).toBe(beta.id);
      expect(byLegacy(segments, "performances:20").workId).toBe(air.id);
    });

    it("playedCitation: cites a seeded source on the segment's played fact", async () => {
      const segment = byLegacy(await prisma.segment.findMany(), "performances:21");
      const citations = await prisma.citation.findMany({ where: { entityId: segment.id }, include: { source: true } });
      expect(citations).toHaveLength(1);
      expect(citations[0]).toMatchObject({ aspect: "SEGMENT_PLAYED", note: "Reported by a taper." });
      expect(citations[0].source?.key).toBe("gdsets");
    });

    it("AddedSegment: takes a public note and the aborted extent", async () => {
      const added = byLegacy(await prisma.segment.findMany(), "performances:15:added:1");
      expect(added.extent).toBe("ABORTED");
      expect(await noteRows("performances:15:added:1")).toEqual([["Stopped after a bar.", true]]);
    });
  });

  it("CREDIT_CITATIONS: every credit of the work cites the source, with its place", async () => {
    const work = await prisma.work.findFirstOrThrow({ where: { legacyId: "songs:1" } });
    const credits = await prisma.credit.findMany({ where: { workId: work.id } });
    expect(credits.length).toBeGreaterThan(0);
    const citations = await prisma.citation.findMany({ where: { aspect: "WORK_CREDIT", entityId: { in: credits.map((c) => c.id) } }, include: { source: true } });
    expect(citations).toHaveLength(credits.length);
    for (const citation of citations) {
      expect(citation).toMatchObject({ place: "Page 3", note: "Credit as printed." });
      expect(citation.source?.key).toBe("whitegum");
    }
  });

  describe("work-level, lineup and credit fixes from the note review (HSA-330)", () => {
    const person = async (name: string) => prisma.person.findFirstOrThrow({ where: { name } });

    it("OutsideWork.authors: one credit for each writer, in order", async () => {
      const work = await prisma.work.findFirstOrThrow({ where: { legacyId: "outside-works:duet" } });
      const credits = await prisma.credit.findMany({ where: { workId: work.id }, include: { person: true }, orderBy: { position: "asc" } });
      expect(credits.map((c) => c.person.name)).toEqual(["Test Poet", "Second Poet"]);
    });

    it("SEGMENT_REFERENCES: quotes a song, alludes to an outside work and to a suite", async () => {
      const segment = byLegacy(await prisma.segment.findMany(), "performances:25");
      const refs = await prisma.reference.findMany({ where: { fromId: segment.id }, include: { referenceKind: true }, orderBy: { id: "asc" } });
      const song = await prisma.work.findFirstOrThrow({ where: { legacyId: "songs:1" } });
      const ode = await prisma.work.findFirstOrThrow({ where: { legacyId: "outside-works:ode" } });
      const suite = await prisma.work.findFirstOrThrow({ where: { title: "Eagle Mall" } });
      expect(refs.map((r) => [r.referenceKind.name, r.toId])).toEqual([["quotes", song.id], ["alludes to", ode.id], ["alludes to", suite.id]]);
    });

    it("WORK_SINGERS: adds a default singer and keeps the old one once", async () => {
      const work = await prisma.work.findFirstOrThrow({ where: { legacyId: "songs:1" } });
      const singers = await prisma.workSinger.findMany({ where: { workId: work.id }, include: { person: true } });
      expect(singers.map((s) => s.person?.name).sort()).toEqual(["Test Bassist", "Test Singer"]);
    });

    it("SEGMENT_VOCALS: adds entries and dedupes with the old ones", async () => {
      const vocals = async (id: number) => {
        const segment = byLegacy(await prisma.segment.findMany(), `performances:${id}`);
        return (await prisma.vocalEntry.findMany({ where: { segmentId: segment.id }, include: { person: true } })).map((v) => `${v.person?.name}:${v.role}`).sort();
      };
      expect(await vocals(8)).toEqual(["Test Bassist:LEAD", "Test Guitarist:HARMONY"]);
      expect(await vocals(26)).toEqual(["Test Bassist:BACKING", "Test Guitarist:LEAD"]);
    });

    it("SEGMENT_LINEUP: makes an entry with instruments, and adds instruments to an old entry", async () => {
      const instrumentsOf = async (id: number, name: string) => {
        const segment = byLegacy(await prisma.segment.findMany(), `performances:${id}`);
        const entries = await prisma.lineupEntry.findMany({ where: { segmentId: segment.id, personId: (await person(name)).id }, include: { instruments: { include: { instrument: true } } } });
        return entries.map((e) => e.instruments.map((i) => i.instrument.name).sort());
      };
      expect(await instrumentsOf(27, "Test Bassist")).toEqual([["bass", "guitar"]]);
      // Performance 27 has one old entry for this person, with guitar: the bass joins it.
      expect(await instrumentsOf(27, "Jerry Garcia")).toEqual([["bass", "guitar"]]);
    });

    it("WORK_OTHER_NAMES: adds names to the old ones without repeating one", async () => {
      const work = await prisma.work.findFirstOrThrow({ where: { legacyId: "songs:2" } });
      expect(work.otherNames).toEqual(["Beta Alt", "Beta Extra"]);
    });

    it("WORK_NOTES: puts a note on the work", async () => {
      const work = await prisma.work.findFirstOrThrow({ where: { legacyId: "songs:3" } });
      const notes = await prisma.note.findMany({ where: { legacyId: "name-fixes:work:3", attachments: { some: { entityId: work.id } } } });
      expect(notes.map((n) => [n.body, n.isPublic])).toEqual([["A note from the review.", true]]);
    });

    it("DROPPED_SONGS: makes no work; a re-pointed segment stays, the other is reported unmapped", async () => {
      expect(await prisma.work.findFirst({ where: { legacyId: "songs:24" } })).toBeNull();
      const segments = await prisma.segment.findMany();
      const beta = await prisma.work.findFirstOrThrow({ where: { legacyId: "songs:2" } });
      expect(byLegacy(segments, "performances:28").workId).toBe(beta.id);
      expect(segments.some((s) => s.legacyId === "performances:29")).toBe(false);
      const json = JSON.parse(await readFile(path.join(outputDir, "report.json"), "utf8")) as {
        ledger: Record<string, { dropped: Record<string, unknown[]>; unmapped: Record<string, unknown[]> }>;
      };
      // Only the dropped song gives these: its own drop reason, and performance 29 as not mapped.
      expect(json.ledger.songs.dropped["dropped-song (reviewed list)"].map(String)).toEqual(["24"]);
      expect(json.ledger.performances.unmapped["its song was not migrated"].map(String)).toContain("29");
    });

    it("marks each new export used when applied", async () => {
      const json = JSON.parse(await readFile(path.join(outputDir, "report.json"), "utf8")) as { unmatchedFixes: string[] };
      const mine = json.unmatchedFixes.filter((e) => /^(SEGMENT_REFERENCES|WORK_SINGERS|SEGMENT_VOCALS|SEGMENT_LINEUP|WORK_OTHER_NAMES|WORK_NOTES|DROPPED_SONGS|OUTSIDE_WORKS|SEGMENT_FIXES 28)/.test(e));
      // The three entries whose only item is skipped are the ones left over.
      expect(mine.sort()).toEqual(["SEGMENT_LINEUP 28", "SEGMENT_REFERENCES 9", "SEGMENT_VOCALS 28"]);
    });

    it("an entry whose only item is skipped matches nothing, and is in the report", async () => {
      const json = JSON.parse(await readFile(path.join(outputDir, "report.json"), "utf8")) as { unmatchedFixes: string[] };
      for (const key of ["SEGMENT_REFERENCES 9", "SEGMENT_LINEUP 28", "SEGMENT_VOCALS 28"]) expect(json.unmatchedFixes).toContain(key);
      const report = await readFile(path.join(outputDir, "report.md"), "utf8");
      for (const key of ["SEGMENT_REFERENCES 9", "SEGMENT_LINEUP 28", "SEGMENT_VOCALS 28"]) expect(report).toContain(`- ${key}`);
      // The repeated reference is logged, not written again.
      expect(report).toContain("Segment references already there (reviewed list)");
    });
  });

  it("moves a contributor line out of the public note and into the show archive (items 119, 120)", async () => {
    const show = byLegacy(await prisma.show.findMany(), "events:1");
    const notes = await prisma.note.findMany({ where: { attachments: { some: { entityId: show.id } } } });
    const text = notes.map((n) => n.body).join("\n");
    expect(text).toContain("Taped by a fan.");
    expect(text).not.toContain("Contributor: Test Contributor");
    // The old private notes of the show are archived, never a note.
    expect(notes.some((n) => n.legacyId === "events:1:privateNotes")).toBe(false);
    expect(text).not.toContain("Old private note of the show");
  });

  it("makes no citation and no contributor person (items 119, 120)", async () => {
    // Only the reviewed list's citations exist (HSA-328): on a played fact and on credits.
    expect(await prisma.citation.count({ where: { OR: [{ aspect: null }, { aspect: { notIn: ["SEGMENT_PLAYED", "WORK_CREDIT"] } }] } })).toBe(0);
    const people = await prisma.person.findMany();
    expect(people.filter((p) => p.legacyId?.startsWith("contributors:"))).toHaveLength(0);
    expect(people.find((p) => p.name === "Test Contributor")).toBeUndefined();
    expect(people.some((p) => p.email !== null)).toBe(false);
  });

  it("clears the month of a season date and moves a time of day to the time label (item 22)", async () => {
    const shows = await prisma.show.findMany();
    expect(byLegacy(shows, "events:13")).toMatchObject({ dateYear: 1976, dateMonth: null, dateDay: null, dateAsWritten: "Summer 1976", dateCertainty: "POSSIBLE" });
    expect(byLegacy(shows, "events:14")).toMatchObject({ timeLabel: "Afternoon", dateAsWritten: null, dateMonth: 6, dateDay: 5 });
  });

  it("gives the sets of a Poetry Reading show the Reading set type (item 16)", async () => {
    const sets = await prisma.set.findMany({ include: { setType: true } });
    expect(byLegacy(sets, "sets:8").setType.name).toBe("Reading");
  });

  it("is not public in any public read of a show (item 120)", async () => {
    const list = JSON.stringify(await listShows("", prisma));
    expect(list).not.toContain("legacyData");
    expect(list).not.toContain("setlist text of the entry");
  });

  it("adds a tease before a performance and a quote after it, as fragments (review list 18)", async () => {
    const segment = await prisma.segment.findFirstOrThrow({ where: { legacyId: "performances:9" } });
    const siblings = await prisma.segment.findMany({ where: { setId: segment.setId }, orderBy: { sortKey: "asc" }, include: { work: true, deliveredBy: true } });
    // The tease comes before the song and its stage talk; the quote comes after both.
    const at = (legacyId: string) => siblings.findIndex((s) => s.legacyId === legacyId);
    expect(at("performances:9:added:1")).toBeLessThan(at("performances:9"));
    expect(at("performances:9:added:2")).toBeGreaterThan(at("performances:9"));
    const [before, after] = [siblings[at("performances:9:added:1")], siblings[at("performances:9:added:2")]];
    expect(before).toMatchObject({ legacyId: "performances:9:added:1", extent: "FRAGMENT", playedCertainty: "CONFIRMED", deliveredById: null });
    expect(before.work?.legacyId).toBe("songs:2");
    expect(after).toMatchObject({ legacyId: "performances:9:added:2", extent: "FRAGMENT", delivery: "SUNG_A_CAPPELLA", playedCertainty: "PROBABLE" });
    expect(after.work?.title).toBe("Test Air");
    expect(after.deliveredBy).not.toBeNull();
  });

  it("gives a spurious show with no old type the type Public Performance", async () => {
    const show = await prisma.show.findFirstOrThrow({ where: { legacyId: "events:4" }, include: { showType: true } });
    expect(show.status).toBe("SPURIOUS");
    expect(show.showType.name).toBe("Public Performance");
  });

  it("gives an interview show the type Interview, whatever its old event type (item 96)", async () => {
    const show = await prisma.show.findFirstOrThrow({ where: { legacyId: "events:6" }, include: { showType: true } });
    expect(show.showType.name).toBe("Interview");
    expect(await prisma.showType.count({ where: { name: "Broadcast" } })).toBe(0);
  });

  it("makes no interview of a show whose content type the reviewed list corrects, and takes its show type from the list", async () => {
    const show = await prisma.show.findFirstOrThrow({ where: { legacyId: "events:18" }, include: { showType: true } });
    expect(show.showType.name).toBe("Studio Session");
    expect(await prisma.segment.count({ where: { set: { showId: show.id } } })).toBe(0);
    expect(await prisma.work.count({ where: { legacyId: "events:18:interview" } })).toBe(0);
  });

  it("puts an interview in the show's existing set; its segment has no flag of its own, even in a private show (HSA-297)", async () => {
    const show = byLegacy(await prisma.show.findMany(), "events:6");
    expect(await prisma.set.count({ where: { showId: show.id } })).toBe(1);
    const segments = await prisma.segment.findMany({ where: { set: { showId: show.id } }, orderBy: { sortKey: "asc" } });
    expect(segments.map((s) => s.legacyId)).toEqual(["performances:10", "events:6:interview"]);
    const privateShow = byLegacy(await prisma.show.findMany(), "events:9");
    const privateSegment = await prisma.segment.findFirstOrThrow({ where: { set: { showId: privateShow.id } } });
    const entity = await prisma.entity.findUniqueOrThrow({ where: { id: privateSegment.id } });
    expect(entity.isPublic).toBe(true);
    expect((await prisma.entity.findUniqueOrThrow({ where: { id: privateShow.id } })).isPublic).toBe(false);
  });
});

describe("legacy import: segments", () => {

  it("applies the stage-talk fixes from review list 03 (items 64, 111, 128)", async () => {
    const people = await prisma.person.findMany();
    const hunter = people.find((p) => p.key === "robert-hunter")!;
    const audience = people.find((p) => p.key === "audience")!;
    const guitarist = byLegacy(people, "musicians:2");
    const set = byLegacy(await prisma.set.findMany(), "sets:2");
    const segments = await prisma.segment.findMany({ where: { setId: set.id }, orderBy: { sortKey: "asc" } });
    expect(segments.map((s) => s.legacyId)).toEqual(["show_banter:4:1", "show_banter:4:2", "show_banter:4:3", "show_banter:4:4", "performances:4", "show_banter:5"]);
    const peggy = byLegacy(await prisma.work.findMany(), "songs:5");
    expect(segments[0]).toMatchObject({ delivery: "PLAYED", workId: peggy.id, extent: "FRAGMENT", wordsAsHeard: null, deliveredById: null });
    expect(segments[1]).toMatchObject({ delivery: "SPOKEN", wordsAsHeard: "Play the test!", deliveredById: audience.id, wordsPublic: true });
    expect(segments[2]).toMatchObject({ wordsAsHeard: "Peggy!", deliveredById: audience.id });
    expect(segments[3]).toMatchObject({ wordsAsHeard: "Sure, here is the test song.", deliveredById: hunter.id });
    expect(segments[5]).toMatchObject({ summary: "Hunter tells a test story.", wordsAsHeard: null, wordsPublic: false });

    const remark = byLegacy(await prisma.segment.findMany(), "show_banter:6");
    expect(remark).toMatchObject({ wordsAsHeard: "A test remark.", deliveredById: guitarist.id, deliveredByCertainty: "POSSIBLE", cutAtStart: true });
    const notes = await prisma.note.findMany({ where: { attachments: { some: { entityId: remark.id } } } });
    expect(notes.map((n) => [n.body, n.isPublic])).toEqual([["see the test page", true]]);
    const references = await prisma.reference.findMany({ where: { fromId: remark.id }, include: { referenceKind: true } });
    expect(references.map((r) => [r.toId, r.referenceKind.name])).toEqual([[byLegacy(await prisma.work.findMany(), "songs:1").id, "alludes to"]]);

    // Row 7: an account split into pieces, each keeping its passage of the old text as its summary.
    const works = await prisma.work.findMany({ include: { workKind: true, credits: { include: { person: true } } } });
    const ode = byLegacy(works, "outside-works:ode");
    const air = byLegacy(works, "outside-works:air");
    const proverb = byLegacy(works, "outside-works:proverb");
    expect([ode.workKind.name, ode.credits.map((c) => c.person.name)]).toEqual(["poem", ["Test Poet"]]);
    expect([air.workKind.name, air.traditional, air.credits]).toEqual(["song", true, []]);
    expect(proverb.credits[0].personId).toBe(ode.credits[0].personId);
    const all = await prisma.segment.findMany({ orderBy: { sortKey: "asc" } });
    const account = ["show_banter:7:1", "show_banter:7:2", "show_banter:7:3"].map((id) => byLegacy(all, id));
    expect(account[0]).toMatchObject({ delivery: "SPOKEN", workId: ode.id, extent: "PARTIAL", deliveredById: guitarist.id, deliveredByCertainty: "CONFIRMED", summary: "A guest recites a stanza of [Test Ode](https://example.org/ode)", wordsAsHeard: null });
    expect(account[1]).toMatchObject({ delivery: "SUNG", workId: air.id, extent: "FRAGMENT", deliveredById: hunter.id, summary: 'and Hunter sings a line of "Test Air."' });
    expect(account[2]).toMatchObject({ delivery: "SPOKEN", workId: null, extent: "COMPLETE", deliveredById: hunter.id, summary: "Hunter then quotes the test proverb." });
    const quotes = await prisma.reference.findMany({ where: { fromId: account[2].id }, include: { referenceKind: true } });
    expect(quotes.map((r) => [r.toId, r.referenceKind.name])).toEqual([[proverb.id, "quotes"]]);

    // Rows with a fix leave list 03; the others stay on it.
    const list03 = JSON.parse(await readFile(path.join(outputDir, "proposals", "03-banter-summaries.json"), "utf8"));
    expect(list03.rows.map((r: { legacyId: string }) => r.legacyId).sort()).toEqual(["show_banter:1", "show_banter:2"]);
  });

  it("feeds the new note lists: quotes and teases, reported, Hunter does not play; an album note stays a note", async () => {
    const rowsOf = async (file: string): Promise<string[]> =>
      (JSON.parse(await readFile(path.join(outputDir, "proposals", file), "utf8")).rows as Array<{ legacyId: string }>).map((r) => r.legacyId);
    expect(await rowsOf("18-quotes-and-teases.json")).toContain("performances:6");
    expect(await rowsOf("19-reported-not-on-tape.json")).toContain("performances:6");
    expect(await rowsOf("20-hunter-does-not-play.json")).toContain("performances:8");
    // Review list 21 is settled by rule: album notes stay notes, on a song or on a segment.
    expect(await rowsOf("21-from-an-album.json")).toEqual([]);
    expect(await prisma.note.count({ where: { legacyId: { in: ["songs:9:publicNotes", "performances:8:publicNotes"] } } })).toBe(2);
  });

  it("keeps an uncertain song as a work and leaves its other segments' certainty alone (item 105)", async () => {
    const all = await prisma.segment.findMany();
    // Song 2 is flagged uncertain; performance 9 of it carries no flag of its own.
    expect(byLegacy(all, "performances:9")).toMatchObject({ workCertainty: "CONFIRMED" });
    expect(byLegacy(all, "performances:9").workId).not.toBeNull();
    // Review list 02: a credited uncertain song is confirmed; one with no credit has a working title.
    const works = await prisma.work.findMany();
    expect(byLegacy(works, "songs:2").titleStatus).toBe("KNOWN");
    expect(byLegacy(works, "songs:21").titleStatus).toBe("WORKING_TITLE");
    const list02 = JSON.parse(await readFile(path.join(outputDir, "proposals", "02-uncertain-songs.json"), "utf8"));
    expect(list02.rows).toEqual([]);
    const list15 = JSON.parse(await readFile(path.join(outputDir, "proposals", "15-old-uncertain-flags.json"), "utf8"));
    expect(list15.rows.some((r: { legacyId: string }) => r.legacyId === "performances:9")).toBe(false);
    expect(list15.rows.some((r: { legacyId: string }) => r.legacyId === "performances:2")).toBe(true);
  });

  it("keeps a listed band's member dates to the month, and another band's to the day (HSA-341)", async () => {
    const months = await prisma.lineupEntry.findFirstOrThrow({ where: { legacyId: "band_musicians:3" } });
    expect([months.dateYear, months.dateMonth, months.dateDay, months.dateEndYear, months.dateEndMonth, months.dateEndDay]).toEqual([1992, 3, null, 1993, 8, null]);
    const days = await prisma.lineupEntry.findFirstOrThrow({ where: { legacyId: "band_musicians:2" } });
    expect([days.dateYear, days.dateMonth, days.dateDay, days.dateEndYear, days.dateEndMonth, days.dateEndDay]).toEqual([1990, 1, 1, 1995, 12, 31]);
    const json = JSON.parse(await readFile(path.join(outputDir, "report.json"), "utf8")) as { unmatchedFixes: string[] };
    expect(json.unmatchedFixes).toContain("MEMBERSHIP_MONTHS 98");
    expect(json.unmatchedFixes).not.toContain("MEMBERSHIP_MONTHS 2");
  });

  it("drops a lineup row that repeats the band, keeps an exception, and marks the others absent for solo Hunter", async () => {
    const entries = await prisma.lineupEntry.findMany();
    expect(entries.filter((e) => e.legacyId === "event_musicians:1")).toHaveLength(0);
    expect(entries.filter((e) => e.legacyId === "event_musicians:2")).toHaveLength(1);
    // A row that differs in vocals, or carries notes, is not a repeat: it is kept (item 84).
    expect(entries.filter((e) => e.legacyId === "event_musicians:3")).toHaveLength(1);
    expect(entries.find((e) => e.legacyId === "event_musicians:3")?.sings).toBe(true);
    expect(entries.filter((e) => e.legacyId === "event_musicians:4")).toHaveLength(1);
    const kept4 = byLegacy(entries, "event_musicians:4");
    const notes = await prisma.note.findMany({ where: { attachments: { some: { entityId: kept4.id } } } });
    expect(notes.map((n) => n.body)).toEqual(["Lineup row remark"]);
    expect(entries.filter((e) => e.legacyId === "performance_musicians:1")).toHaveLength(0);
    const kept = byLegacy(entries, "performance_musicians:2");
    expect(await prisma.lineupInstrument.count({ where: { lineupEntryId: kept.id } })).toBe(1);
    const solo = entries.filter((e) => e.legacyId === "performances:3:isSoloHunter");
    expect(solo.length).toBeGreaterThan(0);
    expect(solo.every((e) => e.absent)).toBe(true);
  });
});

describe("legacy import: works, people and places", () => {

  const creditsOf = async (legacyId: string) => {
    const work = byLegacy(await prisma.work.findMany(), legacyId);
    const credits = await prisma.credit.findMany({ where: { workId: work.id }, include: { role: true, person: true } });
    return { work, lines: credits.map((c) => `${c.role.name}:${c.person.name}`).sort() };
  };

  it("makes no credit for a name on the review list, and lists it (item 121)", async () => {
    const { work, lines } = await creditsOf("songs:8");
    expect(work.traditional).toBe(false);
    expect(lines).toEqual([]);
    const report = await readFile(path.join(outputDir, "report.md"), "utf8");
    expect(report).toContain('songs:8 song_by: "Grateful Dead"');
  });

  it("credits a name marked with ? as possible (review list 08)", async () => {
    const work = byLegacy(await prisma.work.findMany(), "songs:22");
    const credits = await prisma.credit.findMany({ where: { workId: work.id }, include: { person: true }, orderBy: { position: "asc" } });
    expect(credits.map((c) => [c.person.name, c.certainty])).toEqual([["Test Writer", "POSSIBLE"], ["Test Author", "CONFIRMED"]]);
  });

  it("makes an address for every old slug", async () => {
    const paths = (await prisma.address.findMany()).map((a) => a.path);
    expect(paths).toEqual(expect.arrayContaining(["/event/e1", "/shows/e1", "/song/alpha-song", "/venue/test-hall", "/band/test-band"]));
  });

  it("sets show slugs by the rule, fills every missing slug, and forwards each old slug in one hop (HSA-299)", async () => {
    const shows = await prisma.show.findMany();
    expect(byLegacy(shows, "events:1").slug).toBe("1999-01-02-early");
    expect(byLegacy(shows, "events:2").slug).toBe("1999-01-02-late");
    // "Summer 1976": the import keeps the year only.
    expect(byLegacy(shows, "events:13").slug).toBe("1976-xx-xx");
    expect(byLegacy(shows, "events:14").slug).toBe("1977-06-05-afternoon");
    // Two shows on one date with no label: the same band, so the second adds -2.
    expect([byLegacy(shows, "events:10").slug, byLegacy(shows, "events:11").slug]).toEqual(["1993-03-03", "1993-03-03-2"]);
    expect(await resolve("/event/e10", prisma)).toEqual({ type: "redirect", status: 301, to: "/shows/1993-03-03" });
    expect(await resolve("/shows/e1", prisma)).toEqual({ type: "redirect", status: 301, to: "/shows/1999-01-02-early" });
    // Every record with a page has a slug; an old slug that followed the old site stays.
    const counts = await Promise.all([
      prisma.show.count({ where: { slug: null } }),
      prisma.work.count({ where: { slug: null } }),
      prisma.person.count({ where: { slug: null } }),
      prisma.band.count({ where: { slug: null } }),
      prisma.source.count({ where: { slug: null, sourceKind: { name: "album" } } }),
      prisma.place.count({ where: { slug: null } }),
    ]);
    expect(counts).toEqual([0, 0, 0, 0, 0, 0]);
    // Of the sources, only an album has a page and a slug (item 208).
    expect(await prisma.source.count({ where: { slug: { not: null }, OR: [{ sourceKindId: null }, { sourceKind: { name: { not: "album" } } }] } })).toBe(0);
    expect((await prisma.place.findFirstOrThrow({ where: { names: { some: { name: "Testville" } } } })).slug).toBe("testville");
    // A fixed person the import makes itself gets the slug of the name.
    expect((await prisma.person.findFirstOrThrow({ where: { name: "Robert Hunter" } })).slug).toBe("robert-hunter");
    expect(await resolve("/musician/robert-hunter-old", prisma)).toEqual({ type: "redirect", status: 301, to: "/people/robert-hunter" });
  });
});

describe("legacy import: venue fixes (HSA-412)", () => {
  it("gives a fixed venue its new name, town and parent chain, with another name on a parent", async () => {
    const venue = await prisma.place.findFirstOrThrow({ where: { legacyId: "venues:6" }, include: { names: true } });
    expect(venue.names.map((n) => n.name)).toEqual(["Test Theatre"]);
    const chain: string[] = [];
    let id: number | null = venue.parentId;
    while (id !== null) {
      const place = await prisma.place.findUniqueOrThrow({ where: { id }, include: { names: { orderBy: { position: "asc" } } } });
      chain.push(place.names.map((n) => n.name).join(" / "));
      id = place.parentId;
    }
    expect(chain).toEqual(["Test Arts Center", "Test College / TC", "Fixville", "CA", "United States"]);
  });

  it("leaves an unfixed venue unchanged and counts the fix as used", async () => {
    const hall = await prisma.place.findFirstOrThrow({ where: { legacyId: "venues:7" }, include: { names: true } });
    expect(hall.names.map((n) => n.name)).toEqual(["Leus Park"]);
    const json = JSON.parse(await readFile(path.join(outputDir, "report.json"), "utf8")) as { unmatchedFixes: string[] };
    expect(json.unmatchedFixes).not.toContain("VENUE_FIXES 6");
  });
});

describe("legacy import: albums and suites (item 121)", () => {

  it("orders a fixed suite's parts from the reviewed list, with a part no tag names and a new work (review list 09)", async () => {
    const works = await prisma.work.findMany();
    const eagle = await prisma.work.findFirstOrThrow({ where: { title: "Eagle Mall" } });
    const newPart = await prisma.work.findFirstOrThrow({ where: { legacyId: "new-works:test-part" }, include: { credits: { include: { role: true, person: true } } } });
    expect(newPart.title).toBe("Test Part");
    expect(newPart.credits.map((c) => `${c.role.name}:${c.person.name}:${c.certainty}`).sort()).toEqual(["music:Test Composer:CONFIRMED", "words:Robert Hunter:CONFIRMED"]);
    const positions = await prisma.suitePart.findMany({ where: { suiteWorkId: eagle.id }, orderBy: { position: "asc" } });
    expect(positions.map((p) => p.partWorkId)).toEqual([byLegacy(works, "songs:7").id, newPart.id, byLegacy(works, "songs:6").id]);
    const refs = await prisma.reference.findMany({ where: { toId: eagle.id } });
    expect(refs.map((r) => r.legacyId).sort()).toEqual(["new-works:test-part:suitePart", "performances:25:reference:3", "song_tags:4", "songs:7:suitePart"]);
  });

  it("makes a concept album's tracks from its suite order, keeping a track number it has (review list 09)", async () => {
    const works = await prisma.work.findMany();
    const tracks = await prisma.sourceWork.findMany({ where: { source: { title: "Amagamalin Street" } }, orderBy: { position: "asc" } });
    expect(tracks.map((t) => [t.workId, t.position, t.place])).toEqual([
      [byLegacy(works, "songs:5").id, 1, "Track 1"],
      [byLegacy(works, "songs:15").id, 2, null],
    ]);
  });
});

describe("legacy import: corrections from the design review (HSA-297)", () => {
  it("writes no privacy flag on the parts of a private show; the show alone is private", async () => {
    const show = await prisma.show.findFirstOrThrow({ where: { legacyId: "events:7" } });
    const set = await prisma.set.findFirstOrThrow({ where: { legacyId: "sets:6" } });
    const segment = await prisma.segment.findFirstOrThrow({ where: { legacyId: "performances:8" } });
    const lineup = await prisma.lineupEntry.findMany({ where: { legacyId: "event_musicians:6" } });
    const vocals = await prisma.vocalEntry.findMany({ where: { segmentId: segment.id } });
    expect(lineup).toHaveLength(1);
    expect(vocals.length).toBeGreaterThan(0);
    const parts = [set.id, segment.id, ...lineup.map((row) => row.id), ...vocals.map((row) => row.id)];
    const flags = await prisma.entity.findMany({ where: { id: { in: parts } }, select: { isPublic: true } });
    expect(flags).toHaveLength(parts.length);
    expect(flags.every((row) => row.isPublic)).toBe(true);
    expect((await prisma.entity.findUniqueOrThrow({ where: { id: show.id } })).isPublic).toBe(false);
  });

  it("applies a reviewed status and public note, and a reviewed date that clears the written date", async () => {
    const shows = await prisma.show.findMany();
    expect(byLegacy(shows, "events:28").status).toBe("SPURIOUS");
    const notes = await prisma.note.findMany({ where: { legacyId: "name-fixes:show:28" } });
    expect(notes.map((note) => [note.body, note.isPublic])).toEqual([["Probably a misdated tape of another show.", true]]);
    expect(byLegacy(shows, "events:22")).toMatchObject({ dateYear: 1987, dateMonth: 3, dateDay: 4, dateAsWritten: null });
  });

  it("makes a show Hunter did not perform at public, with Hunter absent and its credited note, and counts it nowhere (HSA-400, item 127)", async () => {
    const show = byLegacy(await prisma.show.findMany(), "events:31");
    expect((await prisma.entity.findUniqueOrThrow({ where: { id: show.id } })).isPublic).toBe(true);
    const absent = await prisma.lineupEntry.findMany({ where: { showId: show.id, absent: true } });
    expect(absent.map((row) => row.legacyId)).toEqual(["events:31:hunterAbsent"]);
    const notes = await prisma.note.findMany({ where: { legacyId: "name-fixes:show:31" } });
    expect(notes.map((note) => [note.body, note.isPublic])).toEqual([["Hunter did not perform at this show, according to an invented taper.", true]]);
    expect(await countedShowIds(prisma)).not.toContain(show.id);
  });

  it("maps the old uncertain flag to date certainty when the reviewed list does not cover the show", async () => {
    const shows = await prisma.show.findMany();
    expect(byLegacy(shows, "events:27")).toMatchObject({ statusCertainty: "CONFIRMED", dateCertainty: "POSSIBLE" });
    // A show the list covers keeps the list's answer (the earlier test).
    expect(byLegacy(shows, "events:3")).toMatchObject({ statusCertainty: "CONFIRMED", dateCertainty: "PROBABLE" });
  });

  it("writes the contributors' names, unique and sorted, into the public credits page", async () => {
    const page = await prisma.guidePage.findUniqueOrThrow({ where: { slug: "credits" }, include: { entity: true } });
    expect(page.body).toBe("- Test Contributor\n- Test Guitarist");
    expect(page.entity.isPublic).toBe(true);
  });

  it("runs ANALYZE at the end and says so in the report", async () => {
    expect(await readFile(path.join(outputDir, "report.md"), "utf8")).toContain("ANALYZE ran on the whole database");
  });

  it("gives a show at a town the town's latest name", async () => {
    // Show 15 is at an unknown venue: it sits at its town.
    const show = await prisma.show.findFirstOrThrow({ where: { legacyId: "events:15" } });
    const town = await prisma.place.findFirstOrThrow({ where: { names: { some: { name: "Testville" } } }, include: { names: true } });
    expect(show.placeId).toBe(town.id);
    expect(show.placeNameId).toBe(town.names[0].id);
  });

  it("numbers the sets of a show in the old order when two share a position: main set first, encore last", async () => {
    const sets = await prisma.set.findMany({ where: { legacyId: { in: ["sets:9", "sets:10"] } }, include: { setType: true } });
    expect([byLegacy(sets, "sets:10").setType.name, byLegacy(sets, "sets:10").position]).toEqual(["Set", 1]);
    expect([byLegacy(sets, "sets:9").setType.name, byLegacy(sets, "sets:9").position]).toEqual(["Encore", 2]);
    // A show with no tie keeps its old positions.
    expect((await prisma.set.findFirstOrThrow({ where: { legacyId: "sets:2" } })).position).toBe(2);
  });

  it("sets a show's time label from the reviewed list, and the label shapes the slug", async () => {
    const shows = await prisma.show.findMany();
    expect(byLegacy(shows, "events:23")).toMatchObject({ timeLabel: "Early", slug: "1989-09-09-early" });
    expect(byLegacy(shows, "events:24")).toMatchObject({ timeLabel: "Late", slug: "1989-09-09-late" });
  });

  it("adds an old address from the reviewed list that forwards in one hop", async () => {
    expect(await resolve("/shows/e23-old", prisma)).toEqual({ type: "redirect", status: 301, to: "/shows/1989-09-09-early" });
    // The show's own old address still forwards.
    expect(await resolve("/shows/e23", prisma)).toEqual({ type: "redirect", status: 301, to: "/shows/1989-09-09-early" });
  });

  it("sets a band's display name from the reviewed list; its slug follows and the old address forwards", async () => {
    const band = await prisma.band.findFirstOrThrow({ where: { legacyId: "bands:2" } });
    expect([band.name, band.displayName, band.slug]).toEqual(["Test Duo With A Long Name", "Test Duo", "test-duo"]);
    expect(await resolve("/band/test-duo-old", prisma)).toEqual({ type: "redirect", status: 301, to: "/bands/test-duo" });
    expect(await resolve("/bands/test-duo-old", prisma)).toEqual({ type: "redirect", status: 301, to: "/bands/test-duo" });
  });

  it("drops the named note fields of a set and sets its type by name", async () => {
    const sets = await prisma.set.findMany({ include: { setType: true } });
    expect(byLegacy(sets, "sets:11").setType.name).toBe("Reading");
    const notesOf = async (legacyId: string) => (await prisma.note.findMany({ where: { legacyId: { startsWith: `${legacyId}:` } } })).map((note) => note.legacyId).sort();
    expect(await notesOf("sets:11")).toEqual([]);
    expect(await notesOf("sets:12")).toEqual(["sets:12:privateNotes"]);
  });
});

describe("legacy import: reviewed actions (HSA-329)", () => {
  it("merges a duplicate show into the kept one after its sets go, and its old addresses forward in one hop", async () => {
    expect(await prisma.show.count({ where: { legacyId: "events:29" } })).toBe(0);
    expect(await prisma.set.count({ where: { legacyId: { in: ["sets:13", "sets:15"] } } })).toBe(0);
    expect(await prisma.segment.count({ where: { legacyId: "performances:30" } })).toBe(0);
    const kept = await prisma.show.findFirstOrThrow({ where: { legacyId: "events:30" } });
    const to = `/shows/${kept.slug}`;
    for (const old of ["/shows/e29", "/event/e29", "/shows/e30", "/event/e30"]) expect(await resolve(old, prisma)).toEqual({ type: "redirect", status: 301, to });
    // The kept show keeps its own set; the import made the change as its own admin user.
    expect(await prisma.set.count({ where: { showId: kept.id } })).toBe(1);
    const changesets = await prisma.changeset.findMany({ include: { user: true } });
    expect(changesets.length).toBeGreaterThan(0);
    expect(new Set(changesets.map((c) => c.user.role))).toEqual(new Set(["ADMIN"]));
  });

  it("moves a segment inside its set and adds the private note", async () => {
    const segments = await prisma.segment.findMany({ where: { legacyId: { in: ["performances:31", "performances:32", "performances:33"] } } });
    const order = [...segments].sort((a, b) => (a.sortKey < b.sortKey ? -1 : 1)).map((s) => s.legacyId);
    expect(order).toEqual(["performances:33", "performances:31", "performances:32"]);
    const moved = byLegacy(segments, "performances:33");
    const attached = await prisma.noteAttachment.findMany({ where: { entityId: moved.id }, include: { note: true } });
    expect(attached.map((a) => [a.note.body, a.note.isPublic])).toEqual([["Invented note: the tape runs in this order.", false]]);
  });

  it("counts both actions as used", async () => {
    const json = JSON.parse(await readFile(path.join(outputDir, "report.json"), "utf8")) as { unmatchedFixes: string[] };
    expect(json.unmatchedFixes.filter((entry) => entry.startsWith("REVIEWED_ACTIONS"))).toEqual([]);
  });
});
