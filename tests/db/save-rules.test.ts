import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { MODEL } from "@/lib/content-access";
import { dryRunUndo } from "@/lib/data/changes/undo";
import { ruleReport } from "@/lib/data/rules";
import { DATE_RANGE_TYPES } from "@/lib/data/rules/record-rules";
import { getPrisma } from "@/lib/db";
import { agentActor } from "../support/actors";
import { applyChanges, previewChanges, previewUndo } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// The save rules (`SAVE_RULES` of the rules module): for each rule, one refused save and one
// that goes through. The last test runs the whole-database report. Invented data only.

const db = getPrisma();
const evidence = { ownKnowledge: true };
let agentId: string;
let sourceId: number;

type Edit = Record<string, unknown>;

/** The save refuses the edits, in words that contain `words`. */
async function refuses(edits: Edit[], words: string): Promise<void> {
  await expect(previewChanges(agentId, { evidence, edits })).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(words) });
}

/** The save takes the edits; returns the preview token. */
async function takes(edits: Edit[]): Promise<string> {
  const preview = await previewChanges(agentId, { evidence, edits });
  expect(preview.warnings).toEqual([]);
  expect(preview.token).toMatch(/^suprev_/);
  return preview.token as string;
}

const setType = async (name: string) => (await db.setType.findUniqueOrThrow({ where: { name } })).id;
const person = async (key: string) => (await db.person.create({ data: { id: await entity("PERSON"), key, name: key } })).id;
const work = async (title: string, extra: Edit = {}) =>
  (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: await songWorkKind(), ...extra } })).id;
const passage = async (workId: number, label: string) => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label } })).id;

async function place(names: string[], parentId: number | null = null): Promise<{ id: number; nameIds: number[] }> {
  const id = (await db.place.create({ data: { id: await entity("PLACE"), parentId } })).id;
  const nameIds: number[] = [];
  for (const [position, name] of names.entries()) {
    nameIds.push((await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name, position: position + 1 } })).id);
  }
  return { id, nameIds };
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId, sourceId } = await seedAgentSource(db));
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the save rules", () => {
  it("rule 6: refuses a show with a place and no place name, gives a new show the place's latest name, and lets an undo bring back an old break", async () => {
    const { id: placeId, nameIds } = await place(["The Invented Cellar", "The Invented Cellar Door"]);
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const show = { op: "create", type: "Show", fields: { showTypeId, dateYear: 1975, placeId } };
    await refuses([{ ...show, fields: { ...show.fields, placeNameId: null } }], "has a place but no place name");
    await applyChanges(agentId, await takes([show]));
    expect((await db.show.findFirstOrThrow({ where: { placeId } })).placeNameId).toBe(nameIds[1]);
    // A show stored with no place name is deleted, then the delete is undone: an old break does not stop the undo, so it comes back as it was.
    const old = await addShow({ slug: "1975-02-02", year: 1975, month: 2, day: 2, placeId });
    const deleted = await applyChanges(agentId, await takes([{ op: "delete", type: "Show", id: old, rev: 1 }]));
    if (!deleted.ok) throw new Error("the delete was not applied");
    const undo = await previewUndo(agentId, deleted.changesetId);
    expect((await applyChanges(agentId, undo.token as string)).ok).toBe(true);
    expect((await db.show.findUniqueOrThrow({ where: { id: old } })).placeNameId).toBeNull();
  });

  it("rule 9: refuses two sets at one position, and a show's one main set typed other than Set", async () => {
    const showId = await addShow({ slug: "1975-01-01", year: 1975, month: 1, day: 1 });
    const setId = await addSet(showId, await setType("Set"));
    const encore = { op: "create", type: "Set", fields: { showId, position: 1, setTypeId: await setType("Encore") } };
    await refuses([encore], "2 sets at position 1");
    await refuses([{ op: "update", type: "Set", id: setId, rev: 1, fields: { setTypeId: await setType("First set") } }], 'its type is "Set"');
    await takes([{ ...encore, fields: { ...encore.fields, position: 2 } }]);
  });

  it("rule 10: refuses an event kind on a show with no event name", async () => {
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const eventKindId = (await db.eventKind.findFirstOrThrow()).id;
    const show = { op: "create", type: "Show", fields: { showTypeId, dateYear: 1976, eventKindId } };
    await refuses([show], "has an event kind but no event name");
    await takes([{ ...show, fields: { ...show.fields, eventName: "Invented Fair" } }]);
  });

  it("rule 11: refuses two segments with one sort key in a set", async () => {
    const setId = await addSet(await addShow({ slug: "1977-01-01", year: 1977, month: 1, day: 1 }), await setType("Set"));
    await addSegment(setId, "a", { workId: null });
    const segment = { op: "create", type: "Segment", fields: { setId, sortKey: "a" } };
    await refuses([segment], "segments in one place");
    await takes([{ ...segment, fields: { setId, sortKey: "b" } }]);
  });

  it("rule 12: refuses a second speaker on a talk segment", async () => {
    const setId = await addSet(await addShow({ slug: "1978-01-01", year: 1978, month: 1, day: 1 }), await setType("Set"));
    const segmentId = await addSegment(setId, "a", { workId: null, delivery: "SPOKEN" });
    const speaker = await person("invented-speaker");
    await db.segment.update({ where: { id: segmentId }, data: { deliveredById: speaker } });
    const vocal = { op: "create", type: "VocalEntry", fields: { segmentId, personId: await person("invented-host") } };
    await refuses([vocal], "is talk with 2 speakers");
    await takes([{ ...vocal, fields: { segmentId, personId: speaker } }]);
  });

  it("rule 37: a segment takes several leads, a lead for each of two passages, and refuses the same person, role and part twice (HSA-459)", async () => {
    const own = await work("Invented Duet");
    const [verse, bridge] = [await passage(own, "verse"), await passage(own, "bridge")];
    const setId = await addSet(await addShow({ slug: "1984-01-01", year: 1984, month: 1, day: 1 }), await setType("Set"));
    const segmentId = await addSegment(setId, "a", { workId: own });
    const [ann, ben] = [await person("invented-ann"), await person("invented-ben")];
    const vocal = (personId: number | null, fields: Edit = {}) => ({ op: "create", type: "VocalEntry", fields: { segmentId, personId, role: "LEAD", ...fields } });
    // Two leads of the whole row in one save; the same person twice in one save is refused.
    await refuses([vocal(ann), vocal(ann)], "twice as lead on the same part");
    await refuses([vocal(ann, { scopeNote: "last chorus" }), vocal(ann, { scopeNote: " Last Chorus " })], "twice as lead on the same part");
    const token = await takes([vocal(ann), vocal(ben)]);
    await applyChanges(agentId, token);
    expect(await db.vocalEntry.count({ where: { segmentId } })).toBe(2);
    // Against a stored entry: the same person and role is refused; another role, a passage or an unknown singer is not.
    await refuses([vocal(ben, { scopeNote: "  " })], "twice as lead on the same part");
    await takes([vocal(ben, { role: "HARMONY" }), vocal(ann, { passageId: verse }), vocal(ben, { passageId: bridge }), vocal(null), vocal(null)]);
    // A stored duplicate (written past the save) shows in the report.
    await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId, personId: ann, role: "LEAD" } });
    const report = (await ruleReport(db)).find((row) => row.number === 37);
    expect(report?.breaks?.map((b) => b.record)).toEqual([`Segment ${segmentId}`]);
  });

  it("rule 38: a work takes several default singers and refuses the same person twice (HSA-459)", async () => {
    const own = await work("Invented Duet Two");
    const [ann, ben] = [await person("invented-ann-2"), await person("invented-ben-2")];
    const singer = (personId: number | null) => ({ op: "create", type: "WorkSinger", fields: { workId: own, personId } });
    await refuses([singer(ann), singer(ann)], "twice as a default singer");
    await applyChanges(agentId, await takes([singer(ann), singer(ben)]));
    expect(await db.workSinger.count({ where: { workId: own } })).toBe(2);
    await refuses([singer(ben)], "twice as a default singer");
    await takes([singer(null), singer(null)]);
    // A stored duplicate (written past the save) shows in the report.
    await db.workSinger.create({ data: { id: await entity("WORK_SINGER"), workId: own, personId: ann } });
    const report = (await ruleReport(db)).find((row) => row.number === 38);
    expect(report?.breaks?.map((b) => b.record)).toEqual([`Work ${own}`]);
  });

  it("rule 39: a content row takes a version of its own work only (HSA-455)", async () => {
    const own = await work("Invented Content Song");
    const other = await work("Invented Other Content Song");
    const version = async (workId: number, name: string) => (await db.version.create({ data: { id: await entity("VERSION"), workId, name, versionOf: "WORDS" } })).id;
    const [ownVersion, otherVersion] = [await version(own, "Invented own words"), await version(other, "Invented other words")];
    const content = (versionId: number | null) => ({ op: "create", type: "SourceWork", fields: { sourceId, workId: own, versionId, place: null, position: 1 } });
    await refuses([content(otherVersion)], "is a version of another work");
    await takes([content(ownVersion)]);
    await takes([content(null)]);
    // A stored mismatch (written past the save) shows in the report.
    await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId, workId: own, versionId: otherVersion } });
    const report = (await ruleReport(db)).find((row) => row.number === 39);
    expect(report?.breaks?.map((b) => b.record)).toEqual([`Source ${sourceId}`]);
  });

  it("rule 13: refuses a portion from another work, and an appearance that is not a motif", async () => {
    const own = await work("Invented Song");
    const ownVerse = await passage(own, "verse 1");
    const otherVerse = await passage(await work("Other Invented Song"), "verse 1");
    const setId = await addSet(await addShow({ slug: "1979-01-01", year: 1979, month: 1, day: 1 }), await setType("Set"));
    const segmentId = await addSegment(setId, "a", { workId: own });
    const entry = { op: "create", type: "PortionEntry", fields: { segmentId, position: 1, passageId: otherVerse } };
    await refuses([entry], "belong to another work");
    await refuses([{ op: "create", type: "Appearance", fields: { segmentId, passageId: ownVerse } }], "is not a motif");
    await takes([{ ...entry, fields: { ...entry.fields, passageId: ownVerse } }]);
  });

  it("rule 13: refuses a singer's passage from another work (HSA-353)", async () => {
    const own = await work("Invented Song");
    const ownBridge = await passage(own, "bridge");
    const otherBridge = await passage(await work("Other Invented Song"), "bridge");
    const setId = await addSet(await addShow({ slug: "1979-01-02", year: 1979, month: 1, day: 2 }), await setType("Set"));
    const segmentId = await addSegment(setId, "a", { workId: own });
    const singer = await person("invented-singer");
    const vocal = { op: "create", type: "VocalEntry", fields: { segmentId, personId: singer, role: "HARMONY", passageId: otherBridge } };
    await refuses([vocal], "belong to another work");
    await takes([{ ...vocal, fields: { ...vocal.fields, passageId: ownBridge } }]);
  });

  it("rule 13: a work change leaves no passage covered or rendition on the old work's passages (HSA-372)", async () => {
    const own = await work("Invented Song");
    const ownVerse = await passage(own, "verse 1");
    const other = await work("Other Invented Song");
    const setId = await addSet(await addShow({ slug: "1979-01-03", year: 1979, month: 1, day: 3 }), await setType("Set"));
    const segmentId = await addSegment(setId, "a", { workId: own });
    const entryId = await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId, position: 1, passageId: ownVerse } }).then((row) => row.id);
    await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId, passageId: ownVerse, portionEntryId: entryId, description: "sings it twice" } });
    const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId }, select: { rev: true } });
    await refuses([{ op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { workId: other } }], "belong to another work");
  });

  it("rule 13: a rendition's time is an entry of the rendition's own passage (HSA-372)", async () => {
    const own = await work("Invented Song");
    const verse = await passage(own, "verse 1");
    const chorus = await passage(own, "chorus");
    const setId = await addSet(await addShow({ slug: "1979-01-04", year: 1979, month: 1, day: 4 }), await setType("Set"));
    const segmentId = await addSegment(setId, "a", { workId: own });
    const otherSegmentId = await addSegment(setId, "b", { workId: own });
    const entry = async (segment: number, passageId: number, position: number) =>
      (await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: segment, position, passageId } })).id;
    const verseEntry = await entry(segmentId, verse, 1);
    const elsewhere = await entry(otherSegmentId, chorus, 1);
    const rendition = (fields: Edit) => ({ op: "create", type: "Rendition", fields: { segmentId, description: "sings it twice", ...fields } });
    // HSA-394: the refusal names the row and the passage, not record IDs.
    await refuses([rendition({ passageId: chorus, portionEntryId: verseEntry })], 'A rendition of "chorus" on 1979-01-04 · set 1, row 1 names a time of another passage.');
    await refuses([rendition({ passageId: chorus, portionEntryId: elsewhere })], "belong to another work");
    await takes([rendition({ passageId: verse, portionEntryId: verseEntry })]);
  });

  it("rule 16: refuses two acts at one position on a show's bill", async () => {
    const showId = await addShow({ slug: "1979-06-01", year: 1979, month: 6, day: 1 });
    const actPersonId = await person("invented-opener");
    await db.billEntry.create({ data: { id: await entity("BILL_ENTRY"), showId, actPersonId, role: "HEADLINER", position: 1 } });
    const opener = { op: "create", type: "BillEntry", fields: { showId, actBandId: (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Openers" } })).id, role: "OPENER", position: 1 } };
    await refuses([opener], "2 acts at bill position 1");
    await takes([{ ...opener, fields: { ...opener.fields, position: 2 } }]);
  });

  it("rule 18: refuses a match spelling on two works, and a display version of another work", async () => {
    await work("Invented Tune", { matchSpellings: ["Café Blues"] });
    const other = await work("Other Tune");
    const version = (await db.version.create({ data: { id: await entity("VERSION"), workId: await work("Third Tune"), name: "first" } })).id;
    const update = (fields: Edit) => ({ op: "update", type: "Work", id: other, rev: 1, fields });
    await refuses([update({ matchSpellings: ["Cafe blues!"] })], "a match spelling belongs to one work only");
    await refuses([update({ displayVersionId: version })], "is a version of another work");
    await takes([update({ matchSpellings: ["Other Toon"] })]);
  });

  it("rule 19: refuses a place inside itself at any depth, and a place with no name", async () => {
    const outer = await place(["Invented County"]);
    const middle = await place(["Invented Town"], outer.id);
    const inner = await place(["Invented Hall"], middle.id);
    await refuses([{ op: "update", type: "Place", id: outer.id, rev: 1, fields: { parentId: inner.id } }], `Place ${outer.id} sits inside itself`);
    const venue = { op: "create", type: "Place", ref: "p", fields: { parentId: inner.id } };
    await refuses([venue], "has no name");
    await takes([venue, { op: "create", type: "PlaceName", fields: { placeId: { ref: "p" }, name: "Invented Room", position: 1 } }]);
  });

  it("rule 20: refuses a note attached to no record", async () => {
    const showId = await addShow({ slug: "1980-01-01", year: 1980, month: 1, day: 1 });
    const note = { op: "create", type: "Note", ref: "n", fields: { body: "An invented remark." } };
    await refuses([note], "is attached to no record");
    await takes([note, { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: showId } }]);
  });

  it("rule 22: refuses a change to the date of a source linked to Zotero", async () => {
    const update = (fields: Edit) => ({ op: "update", type: "Source", id: sourceId, rev: 1, fields });
    await refuses([update({ dateYear: 1981 })], "linked to Zotero, so its date is read-only");
    await takes([update({ otherNames: ["Invented notebook"] })]);
    // Item 205: the site owns the title, a linked source's too.
    await takes([update({ title: "Invented notebook, the site's title" })]);
  });

  // A creator has no version number, so a change is a create and a delete: refusing both refuses every change.
  it("rule 22: refuses to add, change or delete a creator of a source linked to Zotero", async () => {
    const stored = await db.sourceCreator.create({ data: { sourceId, position: 1, name: "Invented Writer", creatorType: "author" } });
    const words = "linked to Zotero, so its creators are read-only";
    await refuses([{ op: "create", type: "SourceCreator", fields: { sourceId, position: 2, name: "Other Writer", creatorType: "author" } }], words);
    await refuses([{ op: "delete", type: "SourceCreator", id: stored.id }], words);
  });

  it("rule 24: takes each show-editor citation aspect on its own kind of record, and refuses it on another", async () => {
    const showId = await addShow({ slug: "1982-06-01", year: 1982, month: 6, day: 1 });
    const setId = await addSet(showId, await setType("Set"));
    const segmentId = await addSegment(setId, "a", { workId: null });
    const record = { show: showId, set: setId, segment: segmentId };
    const cases: Array<[aspect: string, right: keyof typeof record, wrong: keyof typeof record]> = [
      ["SHOW_HUNTER_PERFORMED", "show", "segment"],
      ["SET_TYPE", "set", "show"],
      ["SET_BAND", "set", "segment"],
      ["SET_INCOMPLETE_REASON", "set", "show"],
      ["SEGMENT_JOIN", "segment", "set"],
      ["SEGMENT_VOCALS", "segment", "show"],
      ["SEGMENT_DELIVERED_BY", "segment", "set"],
    ];
    const cite = (aspect: string, entityId: number) => ({ op: "create", type: "Citation", fields: { entityId, aspect, sourceId } });
    for (const [aspect, right, wrong] of cases) {
      await refuses([cite(aspect, record[wrong])], `the aspect ${aspect} cites a ${aspect === "SEGMENT_VOCALS" ? "segment or vocal entry" : right}, not a ${wrong}`);
      await takes([cite(aspect, record[right])]);
    }
    // HSA-352: who sang is cited on a singer entry's own record as well.
    const singerId = await person("invented-vocalist");
    const vocalId = (await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId, personId: singerId, role: "HARMONY" } })).id;
    await takes([cite("SEGMENT_VOCALS", vocalId)]);
    await refuses([cite("SEGMENT_JOIN", vocalId)], "the aspect SEGMENT_JOIN cites a segment, not a vocal entry");
    // A citation moved to a record of another kind is refused too; an older aspect is not held to a kind.
    const stored = await db.citation.create({ data: { entityId: showId, aspect: "SHOW_HUNTER_PERFORMED", sourceId } });
    await refuses([{ op: "update", type: "Citation", id: stored.id, rev: 1, fields: { entityId: setId } }], "cites a show, not a set");
    await takes([cite("SHOW_SETLIST", setId)]);
  });

  it("rule 25: refuses a date range whose end does not come after its whole start, on every record with a range", async () => {
    // Every type with a range in the schema is in the rule's list.
    const ranged = Object.entries(MODEL.models).filter(([, info]) => "dateEndYear" in info.fields).map(([type]) => type);
    expect(Object.keys(DATE_RANGE_TYPES).sort()).toEqual(ranged.sort());
    const words = "has a date range whose end does not come after its start";
    const workKindId = await songWorkKind();
    const range = (start: number[], end: number[]) => ({ dateYear: start[0], dateMonth: start[1] ?? null, dateDay: start[2] ?? null, dateEndYear: end[0], dateEndMonth: end[1] ?? null, dateEndDay: end[2] ?? null });
    // A work: an end before the start, a one-day range, an end inside a year-only start.
    for (const [start, end] of [[[1980, 2, 6], [1980, 2, 4]], [[1980, 2, 4], [1980, 2, 4]], [[1980], [1980, 6]]]) {
      await refuses([{ op: "create", type: "Work", fields: { title: "Invented Song", workKindId, ...range(start, end) } }], words);
    }
    await takes([{ op: "create", type: "Work", fields: { title: "Invented Song", workKindId, ...range([1980], [1981]) } }]);
    // A band membership: a lineup entry at band level.
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } })).id;
    const member = { op: "create", type: "LineupEntry", fields: { bandId, personId: await person("invented-member") } };
    await refuses([{ ...member, fields: { ...member.fields, ...range([1977, 5, 1], [1977, 5, 1]) } }], words);
    await takes([{ ...member, fields: { ...member.fields, ...range([1977, 5, 1], [1977, 5, 2]) } }]);
    // HSA-343: a membership kept to the month may start and end in the same month.
    await takes([{ ...member, fields: { ...member.fields, ...range([1977, 5], [1977, 5]) } }]);
    // A show: an update that sends only the end is checked against the stored start.
    const showId = await addShow({ slug: "1984-03-02", year: 1984, month: 3, day: 2 });
    await refuses([{ op: "update", type: "Show", id: showId, rev: 1, fields: { dateEndYear: 1984, dateEndMonth: 3 } }], `Show ${showId} ${words}`);
    await takes([{ op: "update", type: "Show", id: showId, rev: 1, fields: { dateEndYear: 1984, dateEndMonth: 3, dateEndDay: 3 } }]);
    // A source.
    await refuses([{ op: "create", type: "Source", fields: { title: "An Invented Zine", key: "invented-zine", ...range([1985, 4], [1985, 3]) } }], words);
  });

  it("rule 25: a stored bad range blocks only a save that writes that record", async () => {
    // The import can store a one-day membership; saves that leave it alone still go through.
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } })).id;
    const bad = await db.lineupEntry.create({
      data: { id: await entity("LINEUP_ENTRY"), bandId, personId: await person("invented-one-day"), dateYear: 1977, dateMonth: 5, dateDay: 1, dateEndYear: 1977, dateEndMonth: 5, dateEndDay: 1 },
    });
    const other = await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), bandId, personId: await person("invented-other") } });
    await takes([{ op: "update", type: "Band", id: bandId, rev: 1, fields: { name: "Invented Band Renamed" } }]);
    await takes([{ op: "update", type: "LineupEntry", id: other.id, rev: other.rev, fields: { sings: true } }]);
    await refuses([{ op: "update", type: "LineupEntry", id: bad.id, rev: bad.rev, fields: { sings: true } }], "has a date range whose end does not come after its start");
  });

  it("rule 27: refuses a book with no source and his performances with a source; takes a book with its page (HSA-366)", async () => {
    const workId = await work("Test Song");
    const version = async (versionOf = "WORDS") => (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "first", versionOf: versionOf as "WORDS" } })).id;
    const words = await version();
    const update = (id: number, fields: Edit) => ({ op: "update", type: "Version", id, rev: 1, fields });
    await refuses([update(words, { wordsFrom: "BOOK" })], "its words are taken from a book, so it must name the book");
    await refuses([update(words, { wordsFrom: "PERFORMANCES", wordsSourceId: sourceId })], "names no book and no page");
    await refuses([update(words, { wordsFrom: "PERFORMANCES", wordsPlace: "p. 12" })], "names no book and no page");
    await refuses([update(words, { wordsSourceId: sourceId })], "only when its words are taken from a book");
    await refuses([update(await version("TUNE"), { wordsFrom: "PERFORMANCES" })], "only a words version says where its words are taken from");
    await takes([update(words, { wordsFrom: "BOOK", wordsSourceId: sourceId, wordsPlace: "p. 12" })]);
    await takes([update(words, { wordsFrom: "BOOK", wordsSourceId: sourceId })]);
    // A blank page is no page.
    await takes([update(words, { wordsFrom: "PERFORMANCES", wordsPlace: "  " })]);
    // A stored words version that says where its words are taken from cannot turn into a tune version.
    const stored = await version();
    await db.version.update({ where: { id: stored }, data: { wordsFrom: "PERFORMANCES" } });
    await refuses([update(stored, { versionOf: "TUNE" })], "only a words version says where its words are taken from");
  });

  /** HSA-367: a song with two words versions and a variant of each, and one row of it on 1981-03-14 by "Test Band". */
  async function lyricsRow() {
    const workId = await work("Test Song");
    const version = async (name: string) => (await db.version.create({ data: { id: await entity("VERSION"), workId, name } })).id;
    const variant = async (versionId: number, name: string) => (await db.variant.create({ data: { id: await entity("VARIANT"), versionId, name } })).id;
    const [first, second] = [await version("first"), await version("second")];
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
    const showId = await addShow({ slug: "1981-03-14", year: 1981, month: 3, day: 14, bandId });
    const setId = await addSet(showId, await setType("Set"));
    await addSegment(setId, "a", { workId: null, delivery: "SPOKEN" });
    const segmentId = await addSegment(setId, "b", { workId });
    await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: first } });
    return { workId, first, second, firstVariant: await variant(first, "long ending"), secondVariant: await variant(second, "short ending"), showId, setId, segmentId };
  }

  const tick = (segmentId: number, variantId: number) => ({ op: "create", type: "SegmentVariant", fields: { segmentId, variantId } });

  it("rule 28: a row ticks only variants of its words version, and none while its words version is not determined (HSA-367)", async () => {
    const { second, firstVariant, secondVariant, segmentId } = await lyricsRow();
    await refuses([tick(segmentId, secondVariant)], `Segment ${segmentId} (1981-03-14 · Test Band · set 1, row 2) ticks the variant "short ending", but a row ticks only variants of its own words version`);
    await takes([tick(segmentId, firstVariant)]);
    // A stored tick: the row's words version cannot change under it, nor be cleared.
    await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId, variantId: firstVariant } });
    await refuses([{ op: "update", type: "Segment", id: segmentId, rev: 1, fields: { wordsVersionId: second } }], "a row ticks only variants of its own words version");
    await refuses([{ op: "update", type: "Segment", id: segmentId, rev: 1, fields: { wordsVersionId: null } }], "its words version is not determined, so it ticks no variant");
    // The tick goes in the same call as the change: the save takes it.
    const stored = await db.segmentVariant.findFirstOrThrow({ where: { segmentId } });
    await takes([{ op: "update", type: "Segment", id: segmentId, rev: 1, fields: { wordsVersionId: second } }, { op: "delete", type: "SegmentVariant", id: stored.id, rev: 1 }, tick(segmentId, secondVariant)]);
  });

  it("rule 29: a variant changes version only while no row ticks it; the refusal names each row (HSA-367)", async () => {
    const { second, firstVariant, segmentId } = await lyricsRow();
    const move = { op: "update", type: "Variant", id: firstVariant, rev: 1, fields: { versionId: second } };
    // With no row ticking it, the variant moves.
    await takes([move]);
    const stored = await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId, variantId: firstVariant } });
    await refuses([move], `Variant ${firstVariant} cannot move to another version: 1 row ticks it.\n1981-03-14 · Test Band · set 1, row 2\nUntick it on those rows first.`);
    // Untick and move in one call.
    await takes([move, { op: "delete", type: "SegmentVariant", id: stored.id, rev: 1 }]);
  });

  it("rule 30: a rendition needs a description; a blank one is none (HSA-367)", async () => {
    const { segmentId } = await lyricsRow();
    const rendition = (description: string | null) => ({ op: "create", type: "Rendition", fields: { segmentId, description } });
    await refuses([rendition(null)], "(1981-03-14 · Test Band · set 1, row 2) has no description");
    await refuses([rendition("   ")], "has no description");
    await takes([rendition(" sings line one of verse one twice ")]);
  });

  it("rule 31: the passage of a place, and the passage a variant changes, belong to the version's work (HSA-367)", async () => {
    const { workId, first, firstVariant } = await lyricsRow();
    const own = await passage(workId, "verse 1");
    const other = await passage(await work("Other Test Song"), "verse 1");
    const place = (passageId: number) => ({ op: "create", type: "VersionPassage", fields: { versionId: first, position: 1, passageId } });
    const change = (passageId: number) => ({ op: "create", type: "VariantPassage", fields: { variantId: firstVariant, passageId, change: "CHANGED" } });
    await refuses([place(other)], `Version ${first}, place 1: passage ${other} belongs to another work`);
    await refuses([change(other)], `Variant ${firstVariant} changes passage ${other}, which belongs to another work`);
    await takes([place(own), change(own)]);
    // A stored place: its version cannot move to another work.
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: first, position: 1, passageId: own } });
    await refuses([{ op: "update", type: "Version", id: first, rev: 1, fields: { workId: (await db.passage.findUniqueOrThrow({ where: { id: other } })).workId } }], "belongs to another work");
  });

  it("rule 34: the passages of one work have distinct labels, trimmed and ignoring case; another work may repeat one (HSA-370)", async () => {
    const workId = await work("Test Song");
    const first = await passage(workId, "verse 1");
    const second = await passage(workId, "verse 2");
    await passage(await work("Other Test Song"), "verse 1");
    await refuses([{ op: "update", type: "Passage", id: second, rev: 1, fields: { label: " Verse 1 " } }], 'Two passages of one work both have the label "Verse 1"');
    await refuses([{ op: "create", type: "Passage", fields: { workId, label: "VERSE 2" } }], "both have the label");
    // A swap in one call, and a new label, go through.
    await takes([{ op: "update", type: "Passage", id: first, rev: 1, fields: { label: "verse 2" } }, { op: "update", type: "Passage", id: second, rev: 1, fields: { label: "verse 1" } }]);
  });

  it("rule 32: a passage that a row uses cannot be deleted; places and variant passages go with a delete with parts (HSA-367)", async () => {
    const { workId, first, firstVariant, segmentId } = await lyricsRow();
    const verse = await passage(workId, "verse 1");
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: first, position: 1, passageId: verse } });
    await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: firstVariant, passageId: verse, change: "CHANGED" } });
    // Places and variant passages alone: the delete with parts takes them.
    await takes([{ op: "delete", type: "Passage", id: verse, rev: 1, withParts: true }]);
    // Each kind of use by a row blocks it. Deleting the use's entity deletes the use.
    const uses: Array<() => Promise<{ id: number }>> = [
      async () => db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId, position: 1, passageId: verse } }),
      async () => db.rendition.create({ data: { id: await entity("RENDITION"), segmentId, passageId: verse, description: "sings line one of verse one twice" } }),
      async () => db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId, role: "HARMONY", passageId: verse } }),
    ];
    for (const use of uses) {
      const { id } = await use();
      await refuses([{ op: "delete", type: "Passage", id: verse, rev: 1, withParts: true }], 'Passage "verse 1" cannot be deleted. 1 row uses it:\n1981-03-14 · Test Band · Test Song\nTake it off those rows first');
      await db.entity.delete({ where: { id } });
    }
    const motif = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label: "lantern", kind: "MOTIF", motifKey: "lantern" } })).id;
    await db.appearance.create({ data: { id: await entity("APPEARANCE"), segmentId, passageId: motif } });
    await refuses([{ op: "delete", type: "Passage", id: motif, rev: 1 }], "1 row uses it:\n1981-03-14 · Test Band · Test Song");
  });

  it("undo: a tick added after a words version change still blocks the undo of that change (rule 28, HSA-367)", async () => {
    const { second, secondVariant, segmentId } = await lyricsRow();
    // Change 1 moves the row to the second words version (no ticks yet). Change 2 ticks a variant of it.
    const moved = await applyChanges(agentId, await takes([{ op: "update", type: "Segment", id: segmentId, rev: 1, fields: { wordsVersionId: second } }]));
    if (!moved.ok) throw new Error("the change was not applied");
    await applyChanges(agentId, await takes([tick(segmentId, secondVariant)]));
    // The undo would put the row back on the first version, which leaves the tick on the wrong version.
    const { messages } = await dryRunUndo(agentActor(agentId), moved.changesetId);
    expect(messages.join(" ")).toContain('ticks the variant "short ending", but a row ticks only variants of its own words version');
  });

  it("undo: an exact restore of a deleted passage is taken, with its place and the variant's change (rules 31 and 32, HSA-367)", async () => {
    const { workId, first, firstVariant } = await lyricsRow();
    const verse = await passage(workId, "verse 1");
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: first, position: 1, passageId: verse } });
    await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: firstVariant, passageId: verse, change: "CHANGED" } });
    const deleted = await applyChanges(agentId, await takes([{ op: "delete", type: "Passage", id: verse, rev: 1, withParts: true }]));
    if (!deleted.ok) throw new Error("the delete was not applied");
    expect((await dryRunUndo(agentActor(agentId), deleted.changesetId)).messages).toEqual([]);
    expect((await applyChanges(agentId, (await previewUndo(agentId, deleted.changesetId)).token as string)).ok).toBe(true);
    expect(await db.passage.count({ where: { id: verse } })).toBe(1);
    expect(await db.versionPassage.count({ where: { passageId: verse } })).toBe(1);
    expect(await db.variantPassage.count({ where: { passageId: verse } })).toBe(1);
  });

  it("says a rule the database holds in plain words", async () => {
    const showId = await addShow({ slug: "1982-01-01", year: 1982, month: 1, day: 1 });
    const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } })).id;
    const entry = { op: "create", type: "LineupEntry", fields: { personId: await person("invented-player"), showId } };
    await refuses([{ ...entry, fields: { ...entry.fields, bandId } }], "a lineup entry belongs to exactly one of a band, a show, a set or a segment");
    const here = await place(["Invented Hall"]);
    const there = await place(["Other Invented Hall"]);
    const moved = { op: "update", type: "Show", id: showId, rev: 1, fields: { placeId: here.id, placeNameId: there.nameIds[0] } };
    await refuses([moved], "a show's place name is one of its own place's names");    await takes([entry, { ...moved, fields: { placeId: here.id, placeNameId: here.nameIds[0] } }]);
  });

  it("the report runs every rule over the whole database and lists the breaks a save never saw", async () => {
    const clean = await ruleReport(db);
    // The seed's people and source have no slug: only the save and the import's slug step set one.
    expect(clean.filter((row) => row.breaks !== null && row.breaks.length > 0).map((row) => row.number)).toEqual([8]);
    expect(clean.map((row) => row.number)).toEqual(Array.from({ length: 39 }, (_, i) => i + 1));
    const { id: placeId } = await place(["Invented Club"]);
    const showId = await addShow({ slug: "1983-02-04", year: 1983, month: 2, day: 4, placeId });
    await addShow({ slug: "1983-02-04-2", year: 1983, month: 2, day: 4 });
    const mainSet = await addSet(showId, await setType("Set"));
    // The database holds the distinct places of rules 9, 11 and 16 (HSA-460). Rule 9's other half can still break:
    // a show's one main set typed "First set", not "Set".
    await addSet(showId, await setType("Encore"), 2);
    const typedWrong = await addSet(await addShow({ slug: "1983-02-05", year: 1983, month: 2, day: 5 }), await setType("First set"));
    // HSA-367: a rendition written past the save with no description.
    const bare = await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: await addSegment(mainSet, "a", { workId: null }) } });
    await db.note.create({ data: { body: "An invented orphan." } });
    const misplaced = await db.citation.create({ data: { entityId: showId, aspect: "SEGMENT_VOCALS", sourceId } });
    // A one-day range written past the save, as the old data has one.
    const oneDay = await addShow({ slug: "1983-03-01", year: 1983, month: 3, day: 1 });
    await db.show.update({ where: { id: oneDay }, data: { dateEndYear: 1983, dateEndMonth: 3, dateEndDay: 1 } });
    const broken = new Map((await ruleReport(db)).map((row) => [row.number, row.breaks?.map((b) => b.record) ?? null]));
    expect(broken.get(5)).toHaveLength(1);
    expect(broken.get(6)).toEqual([`Show ${showId}`]);
    expect(broken.get(9)).toEqual([`Set ${typedWrong}`]);
    expect(broken.get(20)).toHaveLength(1);
    expect(broken.get(24)).toEqual([`Citation ${misplaced.id}`]);
    expect(broken.get(25)).toEqual([`Show ${oneDay}`]);
    expect(broken.get(30)).toEqual([`Rendition ${bare.id}`]);
    expect(broken.get(32)).toBeNull();
    expect(broken.get(1)).toBeNull();
  });
});
