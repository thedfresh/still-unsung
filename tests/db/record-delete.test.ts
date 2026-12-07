import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { rewriteBacklinks } from "@/lib/data/backlinks";
import { seedLists } from "../../prisma/seed/index.ts";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { buildActionEdits } from "@/lib/data/compound/actions";
import { type RecordLosses } from "@/lib/data/compound/record-losses";
import { deletedRecordLine, deleteRecord, recordDeletePlan } from "@/lib/data/records/delete-record";
import { hasBlockWords } from "@/lib/data/wording/record-delete";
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
// still points at it from outside blocks the delete, in the same words on both routes, each one
// named in plain words with a link; Robert Hunter's record never goes. Two-ended links and
// wikilinks do not block: the review names the other record. Invented data only.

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

/**
 * An address (the database sets it to none on a delete) and a note on the helper work whose text
 * links the record (the backlink is derived: an Undo rebuilds it from the note). `link` is the
 * wikilink, or null for a record no wikilink names.
 */
async function addressAndBacklink(entityId: number, h: Helpers, path: string, link: string | null) {
  await db.address.create({ data: { path, entityId } });
  if (link === null) return;
  const note = await db.note.create({ data: { body: `See [[${link}]].` } });
  await db.noteAttachment.create({ data: { noteId: note.id, entityId: h.work } });
  await rewriteBacklinks(db, { fromNoteId: note.id }, note.body);
}

const mentionKind = async () => (await db.referenceKind.findFirstOrThrow()).id;

/**
 * A work with every kind of part, all the way down: a passage, two versions (the standard one,
 * shown by default, and one based on it), a place in the words, a variant with its line, a usual
 * singer, a credit of one passage and a credit of the version, a suite link, a source's link to
 * it and its version, a mention it makes, an address, a note on another record that links to it, a
 * private passage, and a citation, a note and an outside ID on the work, the passage, the version,
 * the variant, both credits, the suite link and the source's link.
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
  await attach(variant, h, "variant");
  await db.workSinger.create({ data: { id: await entity("WORK_SINGER"), workId: id, personId: h.person } });
  const role = (await db.creditRole.findFirstOrThrow()).id;
  // A credit of the work for one passage, and a credit of the version: each hangs from both.
  const passageCredit = await entity("CREDIT");
  await db.credit.create({ data: { id: passageCredit, workId: id, passageId: passage, personId: h.person, roleId: role, kind: "AS_CREDITED" } });
  const versionCredit = await entity("CREDIT");
  await db.credit.create({ data: { id: versionCredit, versionId: version, personId: h.person, roleId: role, kind: "ATTRIBUTED" } });
  const suitePart = await entity("SUITE_PART");
  await db.suitePart.create({ data: { id: suitePart, suiteWorkId: h.work, partWorkId: id, position: 1 } });
  const sourceLink = await entity("SOURCE_WORK");
  await db.sourceWork.create({ data: { id: sourceLink, sourceId: h.book, workId: id, versionId: version, place: "track 1" } });
  for (const [entityId, tag] of [[passageCredit, "credit-passage"], [versionCredit, "credit-version"], [suitePart, "suite-part"], [sourceLink, "source-link"]] as const) await attach(entityId, h, tag);
  await db.entity.update({ where: { id: passage }, data: { isPublic: false } });
  await addressAndBacklink(id, h, "/songs/invented-song", "song:Invented Song");
  await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: id, toId: h.person, referenceKindId: await mentionKind() } });
  await attach(id, h, "work");
  await attach(passage, h, "passage");
  await attach(version, h, "version");
  return id;
}

/** A person with an instrument, a mention made from the person, an address, a note that links to it, and a citation, a note and an outside ID. */
async function richPerson(h: Helpers, key = "invented-player") {
  const id = await entity("PERSON");
  await db.person.create({ data: { id, name: "Invented Player", key } });
  await db.personInstrument.create({ data: { personId: id, instrumentId: (await db.instrument.findFirstOrThrow()).id } });
  await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: id, toId: h.work, referenceKindId: await mentionKind() } });
  await attach(id, h, "person");
  await addressAndBacklink(id, h, "/people/invented-player", "musician:Invented Player");
  return id;
}

/** A band with a member entry and its instrument, a period, an address, a note that links to it, and a citation, a note and an outside ID on the band, the member entry and the period. */
async function richBand(h: Helpers) {
  const id = await entity("BAND");
  await db.band.create({ data: { id, name: "Invented Band" } });
  const member = await entity("LINEUP_ENTRY");
  await db.lineupEntry.create({ data: { id: member, bandId: id, personId: h.person, dateYear: 1975 } });
  await attach(member, h, "member");
  await db.lineupInstrument.create({ data: { lineupEntryId: member, instrumentId: (await db.instrument.findFirstOrThrow()).id } });
  const period = await entity("PERIOD");
  await db.period.create({ data: { id: period, bandId: id, name: "Invented tour" } });
  await attach(id, h, "band");
  await attach(period, h, "period");
  await addressAndBacklink(id, h, "/bands/invented-band", "band:Invented Band");
  return id;
}

/** A place with two names, an address, a note that links to it, and a citation, a note and an outside ID on the place and its first name. */
async function richPlace(h: Helpers) {
  const id = await entity("PLACE");
  await db.place.create({ data: { id } });
  const first = await entity("PLACE_NAME");
  await db.placeName.create({ data: { id: first, placeId: id, name: "Invented Hall", position: 1 } });
  await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name: "Invented Arena", position: 2 } });
  await attach(id, h, "place");
  await attach(first, h, "place-name");
  await addressAndBacklink(id, h, "/places/invented-hall", "venue:Invented Hall");
  return id;
}

/** A source with a creator, a link to a work, an address, and a citation, a note and an outside ID on the source and on the link. */
async function richSource(h: Helpers) {
  const id = await entity("SOURCE");
  await db.source.create({ data: { id, key: "invented-tape-list", title: "Invented Tape List" } });
  await db.sourceCreator.create({ data: { sourceId: id, position: 1, name: "Invented Compiler", creatorType: "author", personId: h.person } });
  const link = await entity("SOURCE_WORK");
  await db.sourceWork.create({ data: { id: link, sourceId: id, workId: h.work, place: "p. 2" } });
  await attach(link, h, "source-link");
  await attach(id, h, "source");
  await addressAndBacklink(id, h, "/sources/invented-tape-list", null);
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
    backlinks: await db.backlink.findMany({ orderBy: [{ fromNoteId: "asc" }, { toEntityId: "asc" }], select: { fromNoteId: true, fromGuidePageId: true, fromEntityId: true, toEntityId: true, url: true } }),
  };
}

/**
 * What a change did, item by item, sorted: the action, the table, the ID, and the fields it wrote
 * or kept (a version number and a write time aside). A delete keeps the record as it was, with what
 * the database derives from it (its addresses, its backlinks, the display version a work clears
 * before it goes); an update, if there is one, keeps the fields it set.
 */
const itemsBy = async (changesetId: number) => {
  const items = await db.changesetItem.findMany({ where: { changesetId }, select: { action: true, tableName: true, recordId: true, before: true, after: true } });
  const fieldsOf = (json: unknown) => (json && typeof json === "object" ? Object.fromEntries(Object.entries(json).filter(([k]) => k !== "rev" && k !== "updatedAt")) : null);
  return items.map((i) => JSON.stringify([i.action, i.tableName, i.recordId, fieldsOf(i.before), fieldsOf(i.after)])).sort();
};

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

/**
 * The review of a delete that is refused. Every blocker is named in plain words with a link: its
 * link has its own words, and no place reads "Credit #12" or "Credit 12" (the fallback of a link
 * that no one placed).
 */
async function blockedPlan(type: string, id: number) {
  const plan = (await recordDeletePlan(type, id))!;
  expect(plan.refusal, "the delete is refused").not.toBeNull();
  for (const group of plan.blocks) {
    expect(hasBlockWords(group.link), `${group.link} has its own words`).toBe(true);
    for (const place of group.places) {
      expect(place.name, group.link).not.toMatch(/#\d|^[A-Z][A-Za-z]+ \d+$/);
      expect(place.href, `${group.link}: ${place.name}`).not.toBeNull();
    }
    expect(group.places).toHaveLength(group.count);
  }
  return plan;
}

/** The places of a blocked review by link, for example `Credit.personId`. */
const placesOf = (plan: Awaited<ReturnType<typeof blockedPlan>>) => Object.fromEntries(plan.blocks.map((g) => [g.link, g.places]));

/** A show with one set and one row on the helper work. */
async function showWithRow(h: Helpers, date: { year: number; month: number; day: number }, sortKey = "m") {
  const showId = await addShow({ slug: `invented-${date.year}-${date.month}-${date.day}`, ...date });
  const setId = await addSet(showId, (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id);
  const segment = await addSegment(setId, sortKey, { workId: h.work });
  return { showId, setId, segment };
}

const roleId = async () => (await db.creditRole.findFirstOrThrow()).id;

interface Kind {
  type: string;
  name: string;
  build: (h: Helpers) => Promise<number>;
  goes: string[];
  /** What else changes when the record goes: the other end of each link, and the notes that link to it. */
  losses: (h: Helpers) => RecordLosses;
  /** The tables the delete empties of every row the builder made. */
  emptied: Array<keyof Awaited<ReturnType<typeof snapshot>>>;
}

/** The note on the helper work that links to the record: a wikilink that stops working. */
const noteLink = (h: Helpers) => ({ notes: 1, pages: 0, places: [{ name: 'note on work "Invented Helper Song"', href: `/admin/works/${h.work}` }] });
const helperWork = (h: Helpers) => ({ name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` });

const KINDS: Kind[] = [
  {
    type: "Work",
    name: 'work "Invented Song"',
    build: richWork,
    goes: ["2 versions", "1 passage", "1 place in the words", "1 variant", "1 line of a variant", "1 link between versions", "1 usual singer", "2 credits", "1 suite link", "1 link between a source and a work", "8 citations", "1 mention", "8 outside IDs", "8 notes"],
    losses: (h) => ({
      links: [
        { other: helperWork(h), tail: 'loses its part work "Invented Song"' },
        { other: { name: 'source "Invented Book"', href: `/admin/sources/${h.book}` }, tail: 'loses its link to work "Invented Song"' },
      ],
      wikilinks: noteLink(h),
    }),
    emptied: ["passages", "versions", "versionPassages", "versionBases", "variants", "variantPassages", "workSingers", "credits", "suiteParts", "sourceWorks", "references", "externalIds"],
  },
  { type: "Person", name: 'person "Invented Player"', build: (h) => richPerson(h), goes: ["1 instrument", "1 citation", "1 mention", "1 outside ID", "1 note"], losses: (h) => ({ links: [], wikilinks: noteLink(h) }), emptied: ["personInstruments", "references", "externalIds"] },
  { type: "Band", name: 'band "Invented Band"', build: richBand, goes: ["1 period", "1 member entry", "1 instrument", "3 citations", "3 outside IDs", "3 notes"], losses: (h) => ({ links: [], wikilinks: noteLink(h) }), emptied: ["bands", "lineup", "lineupInstruments", "periods", "externalIds"] },
  { type: "Place", name: 'place "Invented Hall"', build: richPlace, goes: ["2 names", "2 citations", "2 outside IDs", "2 notes"], losses: (h) => ({ links: [], wikilinks: noteLink(h) }), emptied: ["places", "placeNames", "externalIds"] },
  {
    type: "Source",
    name: 'source "Invented Tape List"',
    build: richSource,
    goes: ["1 link between a source and a work", "1 creator", "2 citations", "2 outside IDs", "2 notes"],
    losses: (h) => ({ links: [{ other: helperWork(h), tail: 'loses its link to source "Invented Tape List"' }], wikilinks: null }),
    emptied: ["sourceWorks", "sourceCreators", "externalIds"],
  },
];

describe("a record's delete from its editor (HSA-402)", () => {
  for (const kind of KINDS) {
    it(`${kind.type}: lists what goes, deletes every dependent record in one change, one Undo brings it all back, and the agent's delete with parts makes the same edits`, async () => {
      const h = await helpers();
      const id = await kind.build(h);
      const before = await snapshot();

      const plan = await recordDeletePlan(kind.type, id);
      expect(plan).toEqual({ type: kind.type, id, rev: expect.any(Number), name: kind.name, goes: kind.goes, blocks: [], refusal: null, losses: kind.losses(h) });

      const changesBefore = await db.changeset.count();
      const result = await deleteRecord({ type: kind.type, id, rev: plan!.rev, evidence: own }, asAdmin);
      if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
      expect(await db.changeset.count()).toBe(changesBefore + 1);

      const after = await snapshot();
      for (const table of kind.emptied) expect(after[table], table).toEqual([]);
      // The record and its own notes, citations and outside IDs are gone; the helpers' records stay.
      expect(after.entities.some((e) => e.id === id)).toBe(false);
      expect(after.citations).toEqual([]);
      // The note on the helper work that links to the record stays: it is on a record that stays.
      expect((await db.note.findMany()).filter((n) => !n.body.startsWith("See [["))).toEqual([]);
      expect(after.attachments.every((a) => a.entityId === h.work)).toBe(true);
      // The address is set to none, and the backlink goes with the record; the Undo restores both (the snapshot below).
      expect(after.addresses.every((a) => a.entityId !== id)).toBe(true);
      expect(after.backlinks.every((b) => b.toEntityId !== id)).toBe(true);
      expect([await db.person.count({ where: { id: h.person } }), await db.work.count({ where: { id: h.work } }), await db.source.count({ where: { id: h.book } })]).toEqual([1, 1, 1]);

      // The list's line names the record and says what went, in the review's words.
      expect(await deletedRecordLine(kind.type, result.changesetId)).toEqual({ changesetId: result.changesetId, name: kind.name, goes: kind.goes, undone: false });

      const undone = await undoAsAdmin(admin, result.changesetId);
      if (undone.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(undone)}`);
      expect(await snapshot()).toEqual(before);
      expect((await deletedRecordLine(kind.type, result.changesetId))?.undone).toBe(true);

      // The agent's delete with parts makes the same changes: the same deletes and the same updates.
      const adminTook = await itemsBy(result.changesetId);
      const agentChange = await agentDelete(kind.type, id);
      expect(await itemsBy(agentChange)).toEqual(adminTook);
      // The items hold the display version the work cleared before it went: the comparison covers it.
      if (kind.type === "Work") expect(adminTook.some((item) => item.startsWith('["DELETE","works",') && item.includes("displayVersionId"))).toBe(true);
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

  it("a person that credits, singers, member entries, vocal entries, tapes, versions and variants point at is refused, each named by where it is, with a link", async () => {
    const h = await helpers();
    const person = await richPerson(h);
    const { showId, segment } = await showWithRow(h, { year: 1979, month: 5, day: 4 });
    const otherBand = await entity("BAND");
    await db.band.create({ data: { id: otherBand, name: "Invented Other Band" } });
    await db.credit.create({ data: { id: await entity("CREDIT"), workId: h.work, personId: person, roleId: await roleId(), kind: "AS_CREDITED" } });
    await db.workSinger.create({ data: { id: await entity("WORK_SINGER"), workId: h.work, personId: person } });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: person, segmentId: segment } });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: person, bandId: otherBand } });
    await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId: segment, personId: person } });
    await db.recording.create({ data: { id: await entity("RECORDING"), showId, taperId: person } });
    // A version of the helper work: a credit of it, a first known from, and a variant that comes from the person.
    const version = await entity("VERSION");
    await db.version.create({ data: { id: version, workId: h.work, name: "Invented helper words", firstKnownFromId: person } });
    await db.credit.create({ data: { id: await entity("CREDIT"), versionId: version, personId: person, roleId: await roleId(), kind: "ATTRIBUTED" } });
    const variant = await entity("VARIANT");
    await db.variant.create({ data: { id: variant, versionId: version, name: "Invented helper variant", originId: person } });
    // A mention that a passage of the helper work makes.
    const passage = await entity("PASSAGE");
    await db.passage.create({ data: { id: passage, workId: h.work, label: "verse 9", role: "VERSE" } });
    await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: passage, toId: person, referenceKindId: await mentionKind() } });

    const plan = await blockedPlan("Person", person);
    expect(plan.blocks.map((g) => `${g.link}:${g.count}`).sort()).toEqual(
      ["Credit.personId:2", "LineupEntry.personId:2", "Recording.taperId:1", "Reference.toId:1", "Variant.originId:1", "Version.firstKnownFromId:1", "VocalEntry.personId:1", "WorkSinger.personId:1"].sort(),
    );
    const places = placesOf(plan);
    const work = { name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` };
    const lyrics = `/admin/works/${h.work}/lyrics`;
    // A credit reads by its work or its version; a usual singer by its work.
    expect(places["Credit.personId"]).toEqual([work, { name: 'version "Invented helper words"', href: lyrics }]);
    expect(places["WorkSinger.personId"]).toEqual([work]);
    // A member entry reads through its row and show, or its band; a vocal entry through its row.
    expect(places["LineupEntry.personId"].map((p) => p.href)).toEqual([`/admin/shows/${showId}`, `/admin/bands/${otherBand}`]);
    expect(places["VocalEntry.personId"][0].href).toBe(`/admin/shows/${showId}`);
    expect(places["Recording.taperId"][0].href).toBe(`/admin/shows/${showId}`);
    // A version, a variant and a passage link to the lyric page of their work.
    expect(places["Version.firstKnownFromId"]).toEqual([{ name: 'version "Invented helper words"', href: lyrics }]);
    expect(places["Variant.originId"]).toEqual([{ name: 'variant "Invented helper variant"', href: lyrics }]);
    expect(places["Reference.toId"]).toEqual([{ name: 'passage "verse 9"', href: lyrics }]);
    await agentRefused("Person", person, plan.refusal!);
  });

  it("a work that rows take its words or tune from, a row covers a passage of, or ticks a variant of, is refused, each row linked to its show", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const passage = (await db.passage.findFirstOrThrow({ where: { workId: id } })).id;
    const variant = (await db.variant.findFirstOrThrow({ where: { version: { workId: id } } })).id;
    const date = { year: 1979, month: 5, day: 4 };
    const first = await showWithRow(h, date, "a");
    const second = await addSegment(first.setId, "b", { workId: h.work });
    const third = await addSegment(first.setId, "c", { workId: h.work });
    const fourth = await addSegment(first.setId, "d", { workId: h.work });
    const fifth = await addSegment(first.setId, "e", { workId: h.work });
    await db.segment.update({ where: { id: first.segment }, data: { wordsFromWorkId: id } });
    await db.segment.update({ where: { id: second }, data: { tuneFromWorkId: id } });
    await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: third, position: 1, passageId: passage } });
    await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId: fourth, variantId: variant } });
    await db.segment.update({ where: { id: fifth }, data: { wordsVersionId: (await db.version.findFirstOrThrow({ where: { workId: id, name: "Invented words" } })).id } });

    const plan = await blockedPlan("Work", id);
    expect(plan.blocks.map((g) => `${g.link}:${g.target}`).sort()).toEqual(
      [
        "Segment.wordsFromWorkId:it",
        "Segment.tuneFromWorkId:it",
        'PortionEntry.passageId:passage "verse 1"',
        'SegmentVariant.variantId:variant "Invented variant"',
        'Segment.wordsVersionId:version "Invented words"',
      ].sort(),
    );
    for (const group of plan.blocks) expect(group.places[0].href, group.link).toMatch(new RegExp(`^/admin/shows/${first.showId}#segment-\\d+$`));
    await agentRefused("Work", id, plan.refusal!);
  });

  it("a band that a set or a bill row points at is refused, and a place that a show's name or a work's place written points at", async () => {
    const h = await helpers();
    const band = await richBand(h);
    const { showId, setId } = await showWithRow(h, { year: 1979, month: 5, day: 4 });
    await db.set.update({ where: { id: setId }, data: { bandId: band } });
    await db.billEntry.create({ data: { id: await entity("BILL_ENTRY"), showId, actBandId: band, role: "OPENER", position: 1 } });
    const bandPlan = await blockedPlan("Band", band);
    expect(placesOf(bandPlan)["Set.bandId"]).toEqual([{ name: "1979-05-04, set 1", href: `/admin/shows/${showId}#set-${setId}` }]);
    expect(placesOf(bandPlan)["BillEntry.actBandId"][0].href).toBe(`/admin/shows/${showId}`);

    const place = await richPlace(h);
    const hall = (await db.placeName.findFirstOrThrow({ where: { placeId: place, position: 1 } })).id;
    // A show that uses the place's name and holds no place of its own, and a work written at the place.
    const named = await addShow({ slug: "invented-named", year: 1980, month: 2, day: 3 });
    await db.show.update({ where: { id: named }, data: { placeNameId: hall } });
    await db.work.update({ where: { id: h.work }, data: { placeWrittenId: place } });
    const placePlan = await blockedPlan("Place", place);
    expect(placePlan.blocks.map((g) => `${g.link}:${g.target}`).sort()).toEqual(['Show.placeNameId:place name "Invented Hall"', "Work.placeWrittenId:it"].sort());
    expect(placesOf(placePlan)["Work.placeWrittenId"]).toEqual([{ name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` }]);
    expect(placesOf(placePlan)["Show.placeNameId"][0].href).toBe(`/admin/shows/${named}`);
  });

  it("a source that a version takes its words from is refused, the version linked to its lyric page", async () => {
    const h = await helpers();
    const source = await richSource(h);
    const version = await entity("VERSION");
    await db.version.create({ data: { id: version, workId: h.work, name: "Invented book words", wordsSourceId: source } });
    const plan = await blockedPlan("Source", source);
    expect(placesOf(plan)["Version.wordsSourceId"]).toEqual([{ name: 'version "Invented book words"', href: `/admin/works/${h.work}/lyrics` }]);
    await agentRefused("Source", source, plan.refusal!);
  });

  it("a person or a source that a saved change names as its evidence cannot be deleted: the words say so and suggest a merge", async () => {
    const h = await helpers();
    const person = await richPerson(h);
    const source = await richSource(h);
    const base = { userId: agentId, path: "MCP" as const, status: "APPLIED" as const, summary: "Invented change" };
    const byPerson = await db.changeset.create({ data: { ...base, contributorId: person } });
    const bySource = await db.changeset.create({ data: { ...base, sourceId: source } });
    const personPlan = await blockedPlan("Person", person);
    expect(personPlan.refusal).toBe(`The person "Invented Player" cannot be deleted: 1 saved change has it as its evidence (change ${byPerson.id}). The change history names it, so it cannot be deleted. Merge it into another record instead.`);
    expect(personPlan.blocks[0].places).toEqual([{ name: `change ${byPerson.id}`, href: `/admin/changes#change-${byPerson.id}` }]);
    const sourcePlan = await blockedPlan("Source", source);
    expect(sourcePlan.refusal).toContain("The change history names it, so it cannot be deleted. Merge it into another record instead.");
    expect(sourcePlan.blocks[0].places[0].name).toBe(`change ${bySource.id}`);
    await agentRefused("Person", person, personPlan.refusal!);
  });

  it("a link between two records, and a wikilink, do not block: the review names the other record, the delete goes and the Undo restores both", async () => {
    const h = await helpers();
    const id = await richWork(h);
    // A version of the helper work is based on a version of this work.
    const basis = (await db.version.findFirstOrThrow({ where: { workId: id, name: "Invented words" } })).id;
    const other = await entity("VERSION");
    await db.version.create({ data: { id: other, workId: h.work, name: "Invented helper words" } });
    await db.versionBasis.create({ data: { id: await entity("VERSION_BASIS"), versionId: other, basedOnId: basis } });
    const before = await snapshot();
    const plan = (await recordDeletePlan("Work", id))!;
    expect(plan.refusal).toBeNull();
    const lyrics = `/admin/works/${h.work}/lyrics`;
    expect(plan.losses.links).toEqual([
      { other: { name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` }, tail: 'loses its part work "Invented Song"' },
      { other: { name: 'source "Invented Book"', href: `/admin/sources/${h.book}` }, tail: 'loses its link to work "Invented Song"' },
      { other: { name: 'version "Invented helper words"', href: lyrics }, tail: 'loses its basis version "Invented words"' },
    ]);
    expect(plan.losses.wikilinks).toEqual({ notes: 1, pages: 0, places: [{ name: 'note on work "Invented Helper Song"', href: `/admin/works/${h.work}` }] });
    const result = await deleteRecord({ type: "Work", id, rev: plan.rev, evidence: own }, asAdmin);
    if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect(await snapshot()).toEqual(before);
  });

  it("the same call may delete the record that mentions the work, or the mention itself, and the delete goes", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const version = (await db.version.findFirstOrThrow({ where: { workId: id, name: "Invented words" } })).id;
    const person = await richPerson(h);
    const mention = await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: person, toId: version, referenceKindId: await mentionKind() } });
    const refused = 'The work "Invented Song" cannot be deleted: 1 mention on another record names version "Invented words" (person "Invented Player"). Move them to another record or delete them first.';
    await agentRefused("Work", id, refused);
    // The mention's own record is deleted in the same call: nothing stays to lose it.
    const withPerson = [...(await buildActionEdits({ action: "delete_with_parts", type: "Person", id: person })), ...(await buildActionEdits({ action: "delete_with_parts", type: "Work", id }))];
    await previewChanges(agentId, { evidence: own, edits: withPerson });
    // The mention is deleted in the same call, and its record stays.
    const withMention = [{ op: "delete", type: "Reference", id: mention.id, rev: mention.rev }, ...(await buildActionEdits({ action: "delete_with_parts", type: "Work", id }))];
    expect((await applyChanges(agentId, (await previewChanges(agentId, { evidence: own, edits: withMention })).token as string)).ok).toBe(true);
    expect(await db.work.count({ where: { id } })).toBe(0);
    expect(await db.person.count({ where: { id: person } })).toBe(1);
  });

  it("an update in the same call ends the block only if it moves the pointer off the record", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const { segment } = await showWithRow(h, { year: 1979, month: 5, day: 4 });
    await db.segment.update({ where: { id: segment }, data: { workId: id } });
    const rev = (await db.segment.findUniqueOrThrow({ where: { id: segment } })).rev;
    const deleteWork = await buildActionEdits({ action: "delete_with_parts", type: "Work", id });
    // The update does not touch the work: the row still plays it, so the delete is refused.
    await expect(previewChanges(agentId, { evidence: own, edits: [{ op: "update", type: "Segment", id: segment, rev, fields: { summary: "Invented talk" } }, ...deleteWork] })).rejects.toMatchObject({
      code: "invalid_input",
      message: expect.stringContaining("1 row plays it"),
    });
    // The update points the row at another work that this call deletes too: it still plays a deleted work.
    await expect(previewChanges(agentId, { evidence: own, edits: [{ op: "update", type: "Segment", id: segment, rev, fields: { workId: id } }, ...deleteWork] })).rejects.toMatchObject({ code: "invalid_input" });
    // The update moves the row to the helper work: the delete goes.
    const moved = await previewChanges(agentId, { evidence: own, edits: [{ op: "update", type: "Segment", id: segment, rev, fields: { workId: h.work } }, ...deleteWork] });
    expect((await applyChanges(agentId, moved.token as string)).ok).toBe(true);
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
