import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { ruleReport } from "@/lib/data/rules";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges, previewUndo } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// The save rules of architecture 3.2 (the rules module): for each rule, one refused save and one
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

describe("the save rules (architecture 3.2)", () => {
  it("rule 6: refuses a show with a place and no place name, gives a new show the place's latest name, and lets an undo bring back an old break", async () => {
    const { id: placeId, nameIds } = await place(["The Invented Cellar", "The Invented Cellar Door"]);
    const showTypeId = (await db.showType.findFirstOrThrow()).id;
    const show = { op: "create", type: "Show", fields: { showTypeId, dateYear: 1975, placeId } };
    await refuses([{ ...show, fields: { ...show.fields, placeNameId: null } }], "has a place but no place name");
    await applyChanges(agentId, await takes([show]));
    expect((await db.show.findFirstOrThrow({ where: { placeId } })).placeNameId).toBe(nameIds[1]);
    // A show stored with no place name is deleted, then the delete is undone: it comes back as it was.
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
    await refuses([update({ dateYear: 1981 })], "linked to Zotero, so its title and date are read-only");
    await takes([update({ otherNames: ["Invented notebook"] })]);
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
      await refuses([cite(aspect, record[wrong])], `the aspect ${aspect} cites a ${right}, not a ${wrong}`);
      await takes([cite(aspect, record[right])]);
    }
    // A citation moved to a record of another kind is refused too; an older aspect is not held to a kind.
    const stored = await db.citation.create({ data: { entityId: showId, aspect: "SHOW_HUNTER_PERFORMED", sourceId } });
    await refuses([{ op: "update", type: "Citation", id: stored.id, rev: 1, fields: { entityId: setId } }], "cites a show, not a set");
    await takes([cite("SHOW_SETLIST", setId)]);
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
    expect(clean.map((row) => row.number)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    const { id: placeId } = await place(["Invented Club"]);
    const showId = await addShow({ slug: "1983-02-04", year: 1983, month: 2, day: 4, placeId });
    await addShow({ slug: "1983-02-04-2", year: 1983, month: 2, day: 4 });
    await addSet(showId, await setType("Set"));
    await addSet(showId, await setType("Encore"));
    await db.set.updateMany({ where: { showId }, data: { position: 1 } });
    await db.note.create({ data: { body: "An invented orphan." } });
    const misplaced = await db.citation.create({ data: { entityId: showId, aspect: "SEGMENT_VOCALS", sourceId } });
    const broken = new Map((await ruleReport(db)).map((row) => [row.number, row.breaks?.map((b) => b.record) ?? null]));
    expect(broken.get(5)).toHaveLength(1);
    expect(broken.get(6)).toEqual([`Show ${showId}`]);
    expect(broken.get(9)).toEqual([`Show ${showId}`]);
    expect(broken.get(20)).toHaveLength(1);
    expect(broken.get(24)).toEqual([`Citation ${misplaced.id}`]);
    expect(broken.get(1)).toBeNull();
  });
});
