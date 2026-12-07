import { expect } from "vitest";
import { rewriteBacklinks } from "@/lib/data/backlinks";
import { seedLists } from "../../prisma/seed/index.ts";
import { buildActionEdits } from "@/lib/data/compound/actions";
import { recordDeletePlan } from "@/lib/data/records/delete-record";
import { hasBlockWords } from "@/lib/data/wording/record-delete";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "./actors";
import { previewChanges, applyChanges } from "./agent-writes";
import { resetDatabase } from "./reset-database";
import { addSegment, addSet, addShow, entity, songWorkKind } from "./show-builder";

// The records the delete tests of HSA-402 share: one rich record of each kind, a snapshot of every
// table a delete touches, and the agent's route. `tests/db/record-delete.test.ts` is the round trip
// of each kind; `tests/db/record-delete-blocks.test.ts` is what blocks. Invented data only.

export const db = getPrisma();
export const own = { ownKnowledge: true };
export const ctx = { admin: undefined as unknown as CurrentUser, agentId: "" };
export const asAdmin = async () => ctx.admin;

/** The setup of every test: an empty database, the lists, the actors. */
export async function setupRecordDelete() {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin: ctx.admin } = await seedActors());
  ctx.agentId = (await db.user.findFirstOrThrow({ where: { role: "AGENT" } })).id;
}

/** The records the tests share and never delete: a person, a work and a source to cite. */
export async function helpers() {
  const person = await entity("PERSON");
  await db.person.create({ data: { id: person, name: "Invented Helper", key: "invented-helper" } });
  const work = await entity("WORK");
  await db.work.create({ data: { id: work, title: "Invented Helper Song", workKindId: await songWorkKind() } });
  const book = await entity("SOURCE");
  await db.source.create({ data: { id: book, key: "invented-book", title: "Invented Book" } });
  return { person, work, book };
}

export type Helpers = Awaited<ReturnType<typeof helpers>>;

/** A citation, a note of its own and an outside ID on one record. */
export async function attach(entityId: number, h: Helpers, tag: string) {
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
export async function addressAndBacklink(entityId: number, h: Helpers, path: string, link: string | null) {
  await db.address.create({ data: { path, entityId } });
  if (link === null) return;
  const note = await db.note.create({ data: { body: `See [[${link}]].` } });
  await db.noteAttachment.create({ data: { noteId: note.id, entityId: h.work } });
  await rewriteBacklinks(db, { fromNoteId: note.id }, note.body);
}

export const mentionKind = async () => (await db.referenceKind.findFirstOrThrow()).id;

/**
 * A work with every kind of part, all the way down: a passage, two versions (the standard one,
 * shown by default, and one based on it), a place in the words, a variant with its line, a usual
 * singer, a credit of one passage and a credit of the version, a suite link, a source's link to
 * it and its version, a mention it makes, an address, a note on another record that links to it, a
 * private passage, and a citation, a note and an outside ID on the work, the passage, the version,
 * the variant, both credits, the suite link and the source's link.
 */
export async function richWork(h: Helpers) {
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
export async function richPerson(h: Helpers, key = "invented-player") {
  const id = await entity("PERSON");
  await db.person.create({ data: { id, name: "Invented Player", key } });
  await db.personInstrument.create({ data: { personId: id, instrumentId: (await db.instrument.findFirstOrThrow()).id } });
  await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: id, toId: h.work, referenceKindId: await mentionKind() } });
  await attach(id, h, "person");
  await addressAndBacklink(id, h, "/people/invented-player", "musician:Invented Player");
  return id;
}

/** A band with a member entry and its instrument, a period, an address, a note that links to it, and a citation, a note and an outside ID on the band, the member entry and the period. */
export async function richBand(h: Helpers) {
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
export async function richPlace(h: Helpers) {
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
export async function richSource(h: Helpers) {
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
export async function snapshot() {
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
export const itemsBy = async (changesetId: number) => {
  const items = await db.changesetItem.findMany({ where: { changesetId }, select: { action: true, tableName: true, recordId: true, before: true, after: true } });
  const fieldsOf = (json: unknown) => (json && typeof json === "object" ? Object.fromEntries(Object.entries(json).filter(([k]) => k !== "rev" && k !== "updatedAt")) : null);
  return items.map((i) => JSON.stringify([i.action, i.tableName, i.recordId, fieldsOf(i.before), fieldsOf(i.after)])).sort();
};

/** The agent's `delete_with_parts` of the MCP `preview_action`, previewed and applied. Returns the change's ID. */
export async function agentDelete(type: string, id: number): Promise<number> {
  const edits = await buildActionEdits({ action: "delete_with_parts", type, id });
  const preview = await previewChanges(ctx.agentId, { evidence: own, edits });
  const result = await applyChanges(ctx.agentId, preview.token as string);
  expect(result.ok).toBe(true);
  return (await db.changeset.findFirstOrThrow({ where: { userId: ctx.agentId, status: "APPLIED" }, orderBy: { id: "desc" }, select: { id: true } })).id;
}

/** The agent's preview refuses the delete with parts, in exactly these words. */
export async function agentRefused(type: string, id: number, words: string) {
  const edits = await buildActionEdits({ action: "delete_with_parts", type, id });
  await expect(previewChanges(ctx.agentId, { evidence: own, edits })).rejects.toMatchObject({ code: "invalid_input", message: words });
}

/**
 * The review of a delete that is refused. Every blocker is named in plain words with a link: its
 * link has its own words, and no place reads "Credit #12" or "Credit 12" (the fallback of a link
 * that no one placed).
 */
export async function blockedPlan(type: string, id: number) {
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
export const placesOf = (plan: Awaited<ReturnType<typeof blockedPlan>>) => Object.fromEntries(plan.blocks.map((g) => [g.link, g.places]));

/** A show with one set and one row on the helper work. */
export async function showWithRow(h: Helpers, date: { year: number; month: number; day: number }, sortKey = "m") {
  const showId = await addShow({ slug: `invented-${date.year}-${date.month}-${date.day}`, ...date });
  const setId = await addSet(showId, (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id);
  const segment = await addSegment(setId, sortKey, { workId: h.work });
  return { showId, setId, segment };
}

export const roleId = async () => (await db.creditRole.findFirstOrThrow()).id;
