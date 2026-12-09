import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { deletedShowLine, deleteShow, showDeletePlan } from "@/lib/data/shows/delete-show";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { resetDatabase } from "../support/reset-database";
import { entity, showTypeId } from "../support/show-builder";

// HSA-393: the show editor deletes a show with everything that hangs from it, in one save with
// one Undo. The review lists what goes by kind and count; rule 36 refuses the delete while a
// record outside the show points at it. Invented data only.

const db = getPrisma();
let admin: CurrentUser;
const own = { ownKnowledge: true };

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin } = await seedActors());
});
afterAll(async () => {
  await db.$disconnect();
});

const asAdmin = async () => admin;
const NAME = "the show of 1978-07-19, Invented Band, Invented Hall";

/**
 * A show with every kind of dependent, all the way down: two sets, three rows, a bill row, lineup
 * entries with instruments at the show, a set and a row, a singer entry, a recording with an
 * outside ID that a row's citation names, a set's citation, the passage a row covers, its
 * rendition and variant tick, a motif heard, a mention from a row, a note on the show and a row,
 * and a note a row shares with a person outside the show. The work, the person, the band, the
 * place and the source stay.
 */
async function richShow() {
  const [setType, encore] = await db.setType.findMany({ where: { name: { in: ["Set", "Encore"] } }, orderBy: { id: "asc" } });
  const guitar = (await db.instrument.findFirstOrThrow()).id;
  const bandId = await entity("BAND");
  await db.band.create({ data: { id: bandId, name: "Invented Band" } });
  const placeId = await entity("PLACE");
  await db.place.create({ data: { id: placeId } });
  const placeNameId = await entity("PLACE_NAME");
  await db.placeName.create({ data: { id: placeNameId, placeId, name: "Invented Hall", position: 1 } });
  const bob = await entity("PERSON");
  await db.person.create({ data: { id: bob, name: "Invented Bob", key: "invented-bob" } });
  const workId = await entity("WORK");
  await db.work.create({ data: { id: workId, title: "Invented Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  const versionId = await entity("VERSION");
  await db.version.create({ data: { id: versionId, workId, name: "Invented words" } });
  const passageId = await entity("PASSAGE");
  await db.passage.create({ data: { id: passageId, workId, label: "verse 1", role: "VERSE" } });
  const variantId = await entity("VARIANT");
  await db.variant.create({ data: { id: variantId, versionId, name: "Invented variant" } });
  const sourceId = await entity("SOURCE");
  await db.source.create({ data: { id: sourceId, key: "invented-list", title: "Invented list" } });

  const showId = await entity("SHOW");
  await db.show.create({ data: { id: showId, dateYear: 1978, dateMonth: 7, dateDay: 19, slug: "1978-07-19", bandId, placeId, placeNameId, showTypeId: await showTypeId(), legacyData: { raw: "invented" } } });
  const sets: number[] = [];
  for (const [position, type] of [setType, encore].entries()) {
    const id = await entity("SET");
    await db.set.create({ data: { id, showId, position: position + 1, setTypeId: type.id } });
    sets.push(id);
  }
  const song = await entity("SEGMENT");
  await db.segment.create({ data: { id: song, setId: sets[0], sortKey: "a", workId, wordsVersionId: versionId, delivery: "SUNG" } });
  const talk = await entity("SEGMENT");
  await db.segment.create({ data: { id: talk, setId: sets[0], sortKey: "b", delivery: "SPOKEN", summary: "Invented talk." } });
  const encoreRow = await entity("SEGMENT");
  await db.segment.create({ data: { id: encoreRow, setId: sets[1], sortKey: "a", workId, delivery: "PLAYED" } });
  for (const where of [{ showId }, { setId: sets[1] }, { segmentId: song }]) {
    const id = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id, personId: bob, ...where } });
    await db.lineupInstrument.create({ data: { lineupEntryId: id, instrumentId: guitar } });
  }
  await db.billEntry.create({ data: { id: await entity("BILL_ENTRY"), showId, actPersonId: bob, role: "OPENER", position: 1 } });
  await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId: song, personId: bob } });
  const recordingId = await entity("RECORDING");
  await db.recording.create({ data: { id: recordingId, showId } });
  await db.externalId.create({ data: { entityId: recordingId, linkSystemId: (await db.linkSystem.findFirstOrThrow()).id, value: "invented-tape" } });
  await db.citation.create({ data: { entityId: encoreRow, recordingId } });
  await db.citation.create({ data: { entityId: sets[0], sourceId, excerpt: "Invented excerpt" } });
  const portionId = await entity("PORTION_ENTRY");
  await db.portionEntry.create({ data: { id: portionId, segmentId: song, position: 1, passageId } });
  await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: song, passageId, portionEntryId: portionId, description: "Invented change." } });
  await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId: song, variantId } });
  const motifId = await entity("PASSAGE");
  await db.passage.create({ data: { id: motifId, workId, label: "lantern", kind: "MOTIF", motifKey: "lantern" } });
  await db.appearance.create({ data: { id: await entity("APPEARANCE"), segmentId: encoreRow, passageId: motifId } });
  await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: song, toId: workId, referenceKindId: (await db.referenceKind.findFirstOrThrow()).id } });
  const goes = await db.note.create({ data: { body: "Invented remark." } });
  await db.noteAttachment.createMany({ data: [{ noteId: goes.id, entityId: showId }, { noteId: goes.id, entityId: talk }] });
  const stays = await db.note.create({ data: { body: "Invented shared remark." } });
  await db.noteAttachment.createMany({ data: [{ noteId: stays.id, entityId: encoreRow }, { noteId: stays.id, entityId: bob }] });
  await db.address.create({ data: { path: "/shows/1978-07-19", entityId: showId } });
  return { showId, sets, rows: [song, talk, encoreRow], recordingId, bob, workId, sourceId, stays: stays.id };
}

/** Every row of the tables a show's delete touches, without the version number and the write time. */
async function snapshot() {
  const strip = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, rev: undefined, updatedAt: undefined }));
  const all = { orderBy: { id: "asc" as const } };
  return {
    shows: strip(await db.show.findMany(all)),
    sets: strip(await db.set.findMany(all)),
    segments: strip(await db.segment.findMany(all)),
    lineup: strip(await db.lineupEntry.findMany(all)),
    instruments: await db.lineupInstrument.findMany(all),
    bill: strip(await db.billEntry.findMany(all)),
    vocals: strip(await db.vocalEntry.findMany(all)),
    recordings: strip(await db.recording.findMany(all)),
    externalIds: strip(await db.externalId.findMany(all)),
    citations: strip(await db.citation.findMany(all)),
    portions: strip(await db.portionEntry.findMany(all)),
    renditions: strip(await db.rendition.findMany(all)),
    ticks: strip(await db.segmentVariant.findMany(all)),
    appearances: strip(await db.appearance.findMany(all)),
    references: strip(await db.reference.findMany(all)),
    notes: strip(await db.note.findMany(all)),
    attachments: await db.noteAttachment.findMany(all),
    entities: await db.entity.findMany({ ...all, select: { id: true, kind: true, isPublic: true, pageText: true, createdAt: true } }),
    addresses: await db.address.findMany({ orderBy: { path: "asc" }, select: { path: true, entityId: true } }),
  };
}

describe("a show's delete from the show editor (HSA-393)", () => {
  it("lists what goes by kind and count, deletes it all in one change, and one Undo brings it back exactly", async () => {
    const ids = await richShow();
    const before = await snapshot();
    const plan = await showDeletePlan(ids.showId);
    expect(plan).toEqual({
      showId: ids.showId,
      rev: 1,
      slug: "1978-07-19",
      name: NAME,
      goes: ["2 sets", "3 rows", "1 bill row", "1 recording", "1 passage covered", "1 rendition", "1 motif heard", "1 variant tick", "1 vocal entry", "3 lineup entries with 3 instruments", "2 citations", "1 mention", "1 outside ID", "3 notes"],
      stays: '1 note stays: it is also on person "Invented Bob"',
      refusal: null,
    });

    const changesBefore = await db.changeset.count();
    const result = await deleteShow({ showId: ids.showId, rev: plan!.rev, evidence: own }, asAdmin);
    if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
    expect(await db.changeset.count()).toBe(changesBefore + 1);
    const empty = await snapshot();
    for (const table of ["shows", "sets", "segments", "lineup", "instruments", "bill", "vocals", "recordings", "externalIds", "citations", "portions", "renditions", "ticks", "appearances", "references"] as const) {
      expect(empty[table], table).toEqual([]);
    }
    // The note only the show used goes; the shared note stays on the person outside the show.
    expect((await db.note.findMany({ select: { id: true } })).map((n) => n.id)).toEqual([ids.stays]);
    expect(empty.attachments.map((a) => a.entityId)).toEqual([ids.bob]);
    // What the show only pointed at stays; its address now answers that the page was removed.
    const kept = await Promise.all([db.person.findUnique({ where: { id: ids.bob } }), db.work.findUnique({ where: { id: ids.workId } }), db.source.findUnique({ where: { id: ids.sourceId } }), db.band.count(), db.place.count()]);
    expect(kept.map((found) => found !== null && found !== 0)).toEqual([true, true, true, true, true]);
    expect(empty.addresses).toEqual([{ path: "/shows/1978-07-19", entityId: null }]);

    // The show list's line names the show and says what went, in the review's words.
    expect(await deletedShowLine(result.changesetId)).toEqual({ changesetId: result.changesetId, name: NAME, goes: plan!.goes, undone: false });

    const undone = await undoAsAdmin(admin, result.changesetId);
    if (undone.status !== "undone") throw new Error(`undo refused: ${JSON.stringify(undone)}`);
    expect(await snapshot()).toEqual(before);
    expect((await db.show.findUniqueOrThrow({ where: { id: ids.showId } })).legacyData).toEqual({ raw: "invented" });
    expect((await deletedShowLine(result.changesetId))?.undone).toBe(true);
  });

  it("refuses while a record outside the show cites its recording or mentions it, naming each by where it is, and while a change names the recording as evidence", async () => {
    const ids = await richShow();
    const workCitation = await db.citation.create({ data: { entityId: ids.workId, recordingId: ids.recordingId } });
    const mention = await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: ids.bob, toId: ids.rows[2], referenceKindId: (await db.referenceKind.findFirstOrThrow()).id } });
    // A saved change names the recording as its evidence.
    const evidenced = await saveAdminChanges({ edits: [{ op: "update", type: "Person", id: ids.bob, rev: 1, fields: { name: "Invented Robert" } }], evidence: { recordingId: ids.recordingId } }, asAdmin);
    expect(evidenced.status).toBe("saved");
    const before = await snapshot();

    const words =
      'The show of 1978-07-19, Invented Band, Invented Hall cannot be deleted: 1 citation names a recording of it (work "Invented Song"), and 1 mention names it or a record of it (person "Invented Robert"). ' +
      "Remove them first. A recording of it is the evidence for 1 change and cannot be deleted.";
    const plan = await showDeletePlan(ids.showId);
    expect(plan?.refusal).toBe(words);
    // The save refuses in the same words, and writes nothing.
    expect(await deleteShow({ showId: ids.showId, rev: plan!.rev, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [words] });
    expect(await snapshot()).toEqual(before);

    // With the citation and the mention gone, the evidence alone still holds the show.
    await db.citation.delete({ where: { id: workCitation.id } });
    await db.reference.delete({ where: { id: mention.id } });
    await db.entity.delete({ where: { id: mention.id } });
    expect((await showDeletePlan(ids.showId))?.refusal).toBe("The show of 1978-07-19, Invented Band, Invented Hall cannot be deleted. A recording of it is the evidence for 1 change and cannot be deleted.");
  });

  it("names an outside record that has no name of its own through its owner: row, set, show date and band, never an ID", async () => {
    const ids = await richShow();
    const otherBand = await entity("BAND");
    await db.band.create({ data: { id: otherBand, name: "Other Band" } });
    const otherShow = await entity("SHOW");
    await db.show.create({ data: { id: otherShow, dateYear: 1979, dateMonth: 3, dateDay: 2, slug: "1979-03-02", bandId: otherBand, showTypeId: await showTypeId() } });
    const otherSet = await entity("SET");
    await db.set.create({ data: { id: otherSet, showId: otherShow, position: 2, setTypeId: (await db.setType.findFirstOrThrow()).id } });
    const otherRow = await entity("SEGMENT");
    await db.segment.create({ data: { id: otherRow, setId: otherSet, sortKey: "a", workId: ids.workId, delivery: "SUNG" } });
    const entry = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id: entry, personId: ids.bob, segmentId: otherRow } });
    const vocal = await entity("VOCAL_ENTRY");
    await db.vocalEntry.create({ data: { id: vocal, segmentId: otherRow, personId: ids.bob } });
    // A citation on the other show's lineup entry and on its singer entry names this show's recording.
    await db.citation.create({ data: { entityId: entry, recordingId: ids.recordingId } });
    await db.citation.create({ data: { entityId: vocal, recordingId: ids.recordingId } });

    const refusal = (await showDeletePlan(ids.showId))?.refusal;
    expect(refusal).toBe(
      'The show of 1978-07-19, Invented Band, Invented Hall cannot be deleted: 2 citations name its recordings of it (Lineup entry "Invented Bob" of Invented Song, set 2, 1979-03-02, Other Band; Vocal entry "Invented Bob" of Invented Song, set 2, 1979-03-02, Other Band). Remove them first.',
    );
    expect(refusal).not.toMatch(/#\d|entry \d/);
  });

  it("refuses a show that no longer exists, and a review that read an older version", async () => {
    const ids = await richShow();
    expect(await showDeletePlan(ids.showId + 1000)).toBeNull();
    expect((await deleteShow({ showId: ids.showId + 1000, rev: 1, evidence: own }, asAdmin)).status).toBe("blocked");
    await db.show.update({ where: { id: ids.showId }, data: { rev: 2 } });
    expect((await deleteShow({ showId: ids.showId, rev: 1, evidence: own }, asAdmin)).status).toBe("conflict");
    expect(await db.show.count()).toBe(1);
  });
});
