import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { buildActionEdits } from "@/lib/data/compound/actions";
import { deletedRecordLine, deleteRecord, recordDeletePlan } from "@/lib/data/records/delete-record";
import { getPrisma } from "@/lib/db";
import { HUNTER_DELETE_WORDS, HUNTER_KEY } from "@/lib/people/hunter";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-402: a work, person, band, place or source is deleted from its editor with everything that
// hangs from it, in one change with one Undo, through the same delete with parts as the agent's
// `delete_with_parts`. Each test record has a citation, a note and an outside ID. A record that
// still points at it from outside blocks the delete, in the same words on both routes; Robert
// Hunter's record never goes. Invented data only.

const db = getPrisma();
let admin: CurrentUser;
let agentId: string;
const own = { ownKnowledge: true };
const asAdmin = async () => admin;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin } = await seedActors());
  agentId = (await db.user.findFirstOrThrow({ where: { role: "AGENT" } })).id;
});
afterAll(async () => {
  await db.$disconnect();
});

/** The records the tests share and never delete: a person, a work and a source to cite. */
async function helpers() {
  const person = await entity("PERSON");
  await db.person.create({ data: { id: person, name: "Invented Helper", key: "invented-helper" } });
  const work = await entity("WORK");
  await db.work.create({ data: { id: work, title: "Invented Helper Song", workKindId: await songWorkKind() } });
  const book = await entity("SOURCE");
  await db.source.create({ data: { id: book, key: "invented-book", title: "Invented Book" } });
  return { person, work, book };
}

type Helpers = Awaited<ReturnType<typeof helpers>>;

/** A citation, a note of its own and an outside ID on one record. */
async function attach(entityId: number, h: Helpers, tag: string) {
  await db.citation.create({ data: { entityId, sourceId: h.book, place: `p. ${tag}` } });
  const note = await db.note.create({ data: { body: `Invented note ${tag}.` } });
  await db.noteAttachment.create({ data: { noteId: note.id, entityId } });
  await db.externalId.create({ data: { entityId, linkSystemId: (await db.linkSystem.findFirstOrThrow()).id, value: `invented-${tag}` } });
}

const mentionKind = async () => (await db.referenceKind.findFirstOrThrow()).id;

/**
 * A work with every kind of part, all the way down: a passage, two versions (the standard one,
 * shown by default, and one based on it), a place in the words, a variant with its line, a usual
 * singer, a credit of one passage and a credit of the version, a suite link, a source's link to
 * it and its version, a mention it makes, and a citation, a
 * note and an outside ID on the work, the passage and the version.
 */
async function richWork(h: Helpers) {
  const id = await entity("WORK");
  await db.work.create({ data: { id, title: "Invented Song", workKindId: await songWorkKind() } });
  const passage = await entity("PASSAGE");
  await db.passage.create({ data: { id: passage, workId: id, label: "verse 1", role: "VERSE" } });
  const version = await entity("VERSION");
  await db.version.create({ data: { id: version, workId: id, name: "Invented words" } });
  await db.work.update({ where: { id }, data: { displayVersionId: version } });
  const later = await entity("VERSION");
  await db.version.create({ data: { id: later, workId: id, name: "Invented later words" } });
  await db.versionBasis.create({ data: { id: await entity("VERSION_BASIS"), versionId: later, basedOnId: version } });
  await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: version, position: 1, passageId: passage, wording: "Invented line" } });
  const variant = await entity("VARIANT");
  await db.variant.create({ data: { id: variant, versionId: version, name: "Invented variant" } });
  await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: variant, passageId: passage, change: "CHANGED", wording: "Invented other line" } });
  await db.workSinger.create({ data: { id: await entity("WORK_SINGER"), workId: id, personId: h.person } });
  const role = (await db.creditRole.findFirstOrThrow()).id;
  // A credit of the work for one passage, and a credit of the version: each hangs from both.
  await db.credit.create({ data: { id: await entity("CREDIT"), workId: id, passageId: passage, personId: h.person, roleId: role, kind: "AS_CREDITED" } });
  await db.credit.create({ data: { id: await entity("CREDIT"), versionId: version, personId: h.person, roleId: role, kind: "ATTRIBUTED" } });
  await db.suitePart.create({ data: { id: await entity("SUITE_PART"), suiteWorkId: h.work, partWorkId: id, position: 1 } });
  await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId: h.book, workId: id, versionId: version, place: "track 1" } });
  await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: id, toId: h.person, referenceKindId: await mentionKind() } });
  await attach(id, h, "work");
  await attach(passage, h, "passage");
  await attach(version, h, "version");
  return id;
}

/** A person with an instrument, a mention made from the person, and a citation, a note and an outside ID. */
async function richPerson(h: Helpers, key = "invented-player") {
  const id = await entity("PERSON");
  await db.person.create({ data: { id, name: "Invented Player", key } });
  await db.personInstrument.create({ data: { personId: id, instrumentId: (await db.instrument.findFirstOrThrow()).id } });
  await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: id, toId: h.work, referenceKindId: await mentionKind() } });
  await attach(id, h, "person");
  return id;
}

/** A band with a member entry and its instrument, a period, and a citation, a note and an outside ID on the band and the period. */
async function richBand(h: Helpers) {
  const id = await entity("BAND");
  await db.band.create({ data: { id, name: "Invented Band" } });
  const member = await entity("LINEUP_ENTRY");
  await db.lineupEntry.create({ data: { id: member, bandId: id, personId: h.person, dateYear: 1975 } });
  await db.lineupInstrument.create({ data: { lineupEntryId: member, instrumentId: (await db.instrument.findFirstOrThrow()).id } });
  const period = await entity("PERIOD");
  await db.period.create({ data: { id: period, bandId: id, name: "Invented tour" } });
  await attach(id, h, "band");
  await attach(period, h, "period");
  return id;
}

/** A place with two names, and a citation, a note and an outside ID on the place and its first name. */
async function richPlace(h: Helpers) {
  const id = await entity("PLACE");
  await db.place.create({ data: { id } });
  const first = await entity("PLACE_NAME");
  await db.placeName.create({ data: { id: first, placeId: id, name: "Invented Hall", position: 1 } });
  await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name: "Invented Arena", position: 2 } });
  await attach(id, h, "place");
  await attach(first, h, "place-name");
  return id;
}

/** A source with a creator, a link to a work, and a citation, a note and an outside ID. */
async function richSource(h: Helpers) {
  const id = await entity("SOURCE");
  await db.source.create({ data: { id, key: "invented-tape-list", title: "Invented Tape List" } });
  await db.sourceCreator.create({ data: { sourceId: id, position: 1, name: "Invented Compiler", creatorType: "author", personId: h.person } });
  await db.sourceWork.create({ data: { id: await entity("SOURCE_WORK"), sourceId: id, workId: h.work, place: "p. 2" } });
  await attach(id, h, "source");
  return id;
}

/** Every row of the tables a delete of these kinds touches, without the version number and the write time. */
async function snapshot() {
  const strip = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, rev: undefined, updatedAt: undefined }));
  const all = { orderBy: { id: "asc" as const } };
  return {
    works: strip(await db.work.findMany(all)),
    passages: strip(await db.passage.findMany(all)),
    versions: strip(await db.version.findMany(all)),
    versionPassages: strip(await db.versionPassage.findMany(all)),
    versionBases: strip(await db.versionBasis.findMany(all)),
    variants: strip(await db.variant.findMany(all)),
    variantPassages: strip(await db.variantPassage.findMany(all)),
    workSingers: strip(await db.workSinger.findMany(all)),
    credits: strip(await db.credit.findMany(all)),
    suiteParts: strip(await db.suitePart.findMany(all)),
    sourceWorks: strip(await db.sourceWork.findMany(all)),
    people: strip(await db.person.findMany(all)),
    personInstruments: await db.personInstrument.findMany(all),
    bands: strip(await db.band.findMany(all)),
    lineup: strip(await db.lineupEntry.findMany(all)),
    lineupInstruments: await db.lineupInstrument.findMany(all),
    periods: strip(await db.period.findMany(all)),
    places: strip(await db.place.findMany(all)),
    placeNames: strip(await db.placeName.findMany(all)),
    sources: strip(await db.source.findMany(all)),
    sourceCreators: await db.sourceCreator.findMany(all),
    citations: strip(await db.citation.findMany(all)),
    references: strip(await db.reference.findMany(all)),
    notes: strip(await db.note.findMany(all)),
    attachments: await db.noteAttachment.findMany(all),
    externalIds: strip(await db.externalId.findMany(all)),
    entities: await db.entity.findMany({ ...all, select: { id: true, kind: true, isPublic: true, pageText: true, createdAt: true } }),
    addresses: await db.address.findMany({ orderBy: { path: "asc" }, select: { path: true, entityId: true } }),
  };
}

/** The records a change deleted, by table and ID, sorted. */
const deletedBy = async (changesetId: number) =>
  (await db.changesetItem.findMany({ where: { changesetId, action: "DELETE" }, select: { tableName: true, recordId: true } })).map((i) => `${i.tableName}:${i.recordId}`).sort();

/** The agent's `delete_with_parts` of the MCP `preview_action`, previewed and applied. Returns the change's ID. */
async function agentDelete(type: string, id: number): Promise<number> {
  const edits = await buildActionEdits({ action: "delete_with_parts", type, id });
  const preview = await previewChanges(agentId, { evidence: own, edits });
  const result = await applyChanges(agentId, preview.token as string);
  expect(result.ok).toBe(true);
  return (await db.changeset.findFirstOrThrow({ where: { userId: agentId, status: "APPLIED" }, orderBy: { id: "desc" }, select: { id: true } })).id;
}

/** The agent's preview refuses the delete with parts, in exactly these words. */
async function agentRefused(type: string, id: number, words: string) {
  const edits = await buildActionEdits({ action: "delete_with_parts", type, id });
  await expect(previewChanges(agentId, { evidence: own, edits })).rejects.toMatchObject({ code: "invalid_input", message: words });
}

interface Kind {
  type: string;
  name: string;
  build: (h: Helpers) => Promise<number>;
  goes: string[];
  /** The tables the delete empties of every row the builder made. */
  emptied: Array<keyof Awaited<ReturnType<typeof snapshot>>>;
}

const KINDS: Kind[] = [
  {
    type: "Work",
    name: 'work "Invented Song"',
    build: richWork,
    goes: ["2 versions", "1 passage", "1 place in the words", "1 variant", "1 line of a variant", "1 link between versions", "1 usual singer", "2 credits", "1 suite link", "1 link between a source and a work", "3 citations", "1 mention", "3 outside IDs", "3 notes"],
    emptied: ["passages", "versions", "versionPassages", "versionBases", "variants", "variantPassages", "workSingers", "credits", "suiteParts", "sourceWorks", "references", "externalIds"],
  },
  { type: "Person", name: 'person "Invented Player"', build: (h) => richPerson(h), goes: ["1 instrument", "1 citation", "1 mention", "1 outside ID", "1 note"], emptied: ["personInstruments", "references", "externalIds"] },
  { type: "Band", name: 'band "Invented Band"', build: richBand, goes: ["1 period", "1 member entry", "1 instrument", "2 citations", "2 outside IDs", "2 notes"], emptied: ["bands", "lineup", "lineupInstruments", "periods", "externalIds"] },
  { type: "Place", name: 'place "Invented Hall"', build: richPlace, goes: ["2 names", "2 citations", "2 outside IDs", "2 notes"], emptied: ["places", "placeNames", "externalIds"] },
  { type: "Source", name: 'source "Invented Tape List"', build: richSource, goes: ["1 link between a source and a work", "1 creator", "1 citation", "1 outside ID", "1 note"], emptied: ["sourceWorks", "sourceCreators", "externalIds"] },
];

describe("a record's delete from its editor (HSA-402)", () => {
  for (const kind of KINDS) {
    it(`${kind.type}: lists what goes, deletes every dependent record in one change, one Undo brings it all back, and the agent's delete with parts makes the same edits`, async () => {
      const h = await helpers();
      const id = await kind.build(h);
      const before = await snapshot();

      const plan = await recordDeletePlan(kind.type, id);
      expect(plan).toEqual({ type: kind.type, id, rev: expect.any(Number), name: kind.name, goes: kind.goes, blocks: [], refusal: null });

      const changesBefore = await db.changeset.count();
      const result = await deleteRecord({ type: kind.type, id, rev: plan!.rev, evidence: own }, asAdmin);
      if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
      expect(await db.changeset.count()).toBe(changesBefore + 1);

      const after = await snapshot();
      for (const table of kind.emptied) expect(after[table], table).toEqual([]);
      // The record and its own notes, citations and outside IDs are gone; the helpers' records stay.
      expect(after.entities.some((e) => e.id === id)).toBe(false);
      expect(after.citations).toEqual([]);
      expect(after.notes).toEqual([]);
      expect(after.attachments).toEqual([]);
      expect([await db.person.count({ where: { id: h.person } }), await db.work.count({ where: { id: h.work } }), await db.source.count({ where: { id: h.book } })]).toEqual([1, 1, 1]);

      // The list's line names the record and says what went, in the review's words.
      expect(await deletedRecordLine(kind.type, result.changesetId)).toEqual({ changesetId: result.changesetId, name: kind.name, goes: kind.goes, undone: false });

      const undone = await undoAsAdmin(admin, result.changesetId);
      if (undone.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(undone)}`);
      expect(await snapshot()).toEqual(before);
      expect((await deletedRecordLine(kind.type, result.changesetId))?.undone).toBe(true);

      // The agent's delete with parts deletes the same records.
      const adminTook = await deletedBy(result.changesetId);
      const agentChange = await agentDelete(kind.type, id);
      expect(await deletedBy(agentChange)).toEqual(adminTook);
    });
  }

  it("a work that rows play cannot be deleted: the review names each row with a link, and both routes refuse in the same words", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const showId = await addShow({ slug: "1979-05-04", year: 1979, month: 5, day: 4 });
    const setId = await addSet(showId, (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id);
    const segment = await addSegment(setId, "m", { workId: id });
    // A mention on another record names the work's version: the walk would take it without a word.
    await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: h.person, toId: (await db.version.findFirstOrThrow({ where: { name: "Invented words" } })).id, referenceKindId: await mentionKind() } });
    const before = await snapshot();

    const plan = (await recordDeletePlan("Work", id))!;
    expect(plan.blocks).toEqual([
      { link: "Segment.workId", target: "it", count: 1, places: [{ name: "Invented Song, 1979-05-04", href: `/admin/shows/${showId}#segment-${segment}` }] },
      { link: "Reference.toId", target: 'version "Invented words"', count: 1, places: [{ name: 'person "Invented Helper"', href: `/admin/people/${h.person}` }] },
    ]);
    const words = 'The work "Invented Song" cannot be deleted: 1 row plays it (Invented Song, 1979-05-04); 1 mention on another record names version "Invented words" (person "Invented Helper"). Move them to another record or delete them first.';
    expect(plan.refusal).toBe(words);
    expect(await deleteRecord({ type: "Work", id, rev: plan.rev, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [words] });
    await agentRefused("Work", id, words);
    expect(await snapshot()).toEqual(before);
  });

  it("a person, band, place or source that another record points at is refused, named by where that record is", async () => {
    const h = await helpers();
    const person = await richPerson(h);
    await db.citation.create({ data: { entityId: h.work, sourceId: h.book, contributorId: person } });
    expect((await recordDeletePlan("Person", person))!.refusal).toBe('The person "Invented Player" cannot be deleted: 1 citation was given by it (work "Invented Helper Song"). Move them to another record or delete them first.');

    const band = await richBand(h);
    const place = await richPlace(h);
    const showId = await addShow({ slug: "1980-01-02", year: 1980, month: 1, day: 2 });
    await db.show.update({ where: { id: showId }, data: { bandId: band, placeId: place } });
    const child = await entity("PLACE");
    await db.place.create({ data: { id: child, parentId: place } });
    expect((await recordDeletePlan("Band", band))!.refusal).toMatch(/^The band "Invented Band" cannot be deleted: 1 show was played by it \(/);
    const placePlan = (await recordDeletePlan("Place", place))!;
    expect(placePlan.blocks.map((g) => [g.link, g.count])).toEqual([
      ["Show.placeId", 1],
      ["Place.parentId", 1],
    ]);
    await agentRefused("Place", place, placePlan.refusal!);

    const source = await richSource(h);
    await db.citation.create({ data: { entityId: h.work, sourceId: source } });
    const sourcePlan = (await recordDeletePlan("Source", source))!;
    expect(sourcePlan.refusal).toBe('The source "Invented Tape List" cannot be deleted: 1 citation cites it (work "Invented Helper Song"). Move them to another record or delete them first.');
    expect(await deleteRecord({ type: "Source", id: source, rev: sourcePlan.rev, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [sourcePlan.refusal] });
  });

  it("the agent may move the rows first and delete the work in the same call", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const showId = await addShow({ slug: "1979-05-04", year: 1979, month: 5, day: 4 });
    const setId = await addSet(showId, (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id);
    const segment = await addSegment(setId, "m", { workId: id });
    const rev = (await db.segment.findUniqueOrThrow({ where: { id: segment } })).rev;
    const edits = [{ op: "update", type: "Segment", id: segment, rev, fields: { workId: h.work } }, ...(await buildActionEdits({ action: "delete_with_parts", type: "Work", id }))];
    const preview = await previewChanges(agentId, { evidence: own, edits });
    expect((await applyChanges(agentId, preview.token as string)).ok).toBe(true);
    expect(await db.work.count({ where: { id } })).toBe(0);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segment } })).workId).toBe(h.work);
  });

  it("Robert Hunter's person record can never be deleted, with its parts or without, on any route", async () => {
    const h = await helpers();
    const hunter = await richPerson(h, HUNTER_KEY);
    const before = await snapshot();
    const plan = (await recordDeletePlan("Person", hunter))!;
    expect(plan).toMatchObject({ refusal: HUNTER_DELETE_WORDS, goes: [], blocks: [] });
    expect(await deleteRecord({ type: "Person", id: hunter, rev: plan.rev, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [HUNTER_DELETE_WORDS] });
    await agentRefused("Person", hunter, HUNTER_DELETE_WORDS);
    // A plain delete, with the parts removed by hand first, is refused by the save itself.
    await expect(previewChanges(agentId, { evidence: own, edits: [{ op: "delete", type: "Person", id: hunter, rev: plan.rev }] })).rejects.toMatchObject({ message: expect.stringContaining(HUNTER_DELETE_WORDS) });
    expect(await snapshot()).toEqual(before);
  });
});
