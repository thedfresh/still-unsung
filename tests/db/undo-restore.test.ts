import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;
let showId: number;
let entityIds: number[];
let noteAttachmentId: number;
let attachedNoteId: number;
let keptNoteId: number;

const own = { ownKnowledge: true };
const legacyData = { raw: "7/19/78 - Invented Club (Early)", comments: ["First", "Second"], nested: { ref: "not a link", ref2: 3 }, list: [1, 2, 3] };

async function entity(kind: "SET" | "SEGMENT" | "LINEUP_ENTRY" | "BILL_ENTRY" | "SHOW" | "BAND" | "PERSON"): Promise<number> {
  return (await db.entity.create({ data: { kind } })).id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const bandId = await entity("BAND");
  await db.band.create({ data: { id: bandId, name: "Invented Band" } });
  const personId = await entity("PERSON");
  await db.person.create({ data: { id: personId, name: "Invented Person", key: "invented-person" } });
  showId = await entity("SHOW");
  await db.show.create({
    data: { id: showId, dateYear: 1978, dateMonth: 7, dateDay: 19, timeLabel: "early", legacyData, orderOnDate: 2, showTypeId: await showTypeId() },
  });
  const setId = await entity("SET");
  await db.set.create({ data: { id: setId, showId, position: 1, setTypeId: (await db.setType.findFirstOrThrow()).id } });
  const segmentIds: number[] = [];
  for (const [index, sortKey] of ["a", "b"].entries()) {
    const id = await entity("SEGMENT");
    await db.segment.create({ data: { id, setId, sortKey, delivery: "SPOKEN", summary: `Invented talk ${index}.` } });
    segmentIds.push(id);
  }
  const lineupId = await entity("LINEUP_ENTRY");
  await db.lineupEntry.create({ data: { id: lineupId, showId, personId } });
  const billId = await entity("BILL_ENTRY");
  await db.billEntry.create({ data: { id: billId, showId, actBandId: bandId, role: "HEADLINER", position: 1 } });
  entityIds = [setId, ...segmentIds, lineupId, billId];
  // One note is attached to the show and deleted with it. One note stays and only links to it.
  const attached = await db.note.create({ data: { body: "Invented remark about [[1978-07-19 early]]." } });
  attachedNoteId = attached.id;
  noteAttachmentId = (await db.noteAttachment.create({ data: { noteId: attached.id, entityId: showId } })).id;
  keptNoteId = (await db.note.create({ data: { body: "Also see [[1978-07-19 early]]." } })).id;
  await db.backlink.createMany({
    data: [
      { fromNoteId: attached.id, toEntityId: showId },
      { fromNoteId: keptNoteId, toEntityId: showId },
    ],
  });
  await db.address.createMany({
    data: [
      { path: "/event/1978-07-19-early", entityId: showId },
      { path: "/shows/1978-07-19-early", entityId: showId },
    ],
  });
});
afterAll(async () => {
  await db.$disconnect();
});

/** Every row of the show and its dependents, without the version number and the write time. */
async function snapshot() {
  const strip = <T extends object>(rows: T[]) => rows.map((row) => ({ ...row, rev: undefined, updatedAt: undefined }));
  const ids = [showId, ...entityIds];
  return {
    show: strip(await db.show.findMany({ where: { id: showId } })),
    sets: strip(await db.set.findMany({ where: { showId } })),
    segments: strip(await db.segment.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" } })),
    lineup: strip(await db.lineupEntry.findMany({ where: { showId } })),
    bill: strip(await db.billEntry.findMany({ where: { showId } })),
    notes: strip(await db.note.findMany({ orderBy: { id: "asc" } })),
    attachments: await db.noteAttachment.findMany({ orderBy: { id: "asc" } }),
    // The `entities` row is made again by the restore, so its own creation time is new. Its kind and flag are not.
    entities: await db.entity.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" }, select: { id: true, kind: true, isPublic: true } }),
    addresses: await db.address.findMany({ orderBy: { path: "asc" }, select: { path: true, entityId: true } }),
    backlinks: await db.backlink.findMany({ orderBy: { fromNoteId: "asc" }, select: { fromNoteId: true, toEntityId: true, url: true } }),
  };
}

describe("undo of a deleted show", () => {
  it("brings back every field, every dependent row, the old addresses and the backlinks", async () => {
    const before = await snapshot();
    const rows = {
      show: await db.show.findUniqueOrThrow({ where: { id: showId } }),
      sets: await db.set.findMany({ where: { showId } }),
      segments: await db.segment.findMany({ where: { id: { in: entityIds } } }),
      lineup: await db.lineupEntry.findMany({ where: { showId } }),
      bill: await db.billEntry.findMany({ where: { showId } }),
    };
    const withRev = (type: string, row: { id: number; rev: number }) => ({ op: "delete", type, id: row.id, rev: row.rev });
    const result = await saveAdminChanges(
      {
        evidence: own,
        edits: [
          { op: "delete", type: "NoteAttachment", id: noteAttachmentId },
          { op: "delete", type: "Note", id: attachedNoteId, rev: 1 },
          ...rows.segments.map((row) => withRev("Segment", row)),
          ...rows.lineup.map((row) => withRev("LineupEntry", row)),
          ...rows.bill.map((row) => withRev("BillEntry", row)),
          ...rows.sets.map((row) => withRev("Set", row)),
          withRev("Show", rows.show),
        ],
      },
      async () => admin,
    );
    if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
    expect(await db.show.count()).toBe(0);
    expect(await db.address.count({ where: { entityId: null } })).toBe(2);
    expect(await db.backlink.count({ where: { toEntityId: showId } })).toBe(0);

    const undone = await undoAsAdmin(admin, result.changesetId);
    if (undone.status !== "undone") throw new Error(`undo refused: ${undone.messages.join(" ")}`);

    const after = await snapshot();
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).legacyData).toEqual(legacyData);
    expect(after).toEqual(before);
    expect(after.addresses.every((a) => a.entityId === showId)).toBe(true);
    expect(await db.backlink.count({ where: { toEntityId: showId } })).toBe(2);
    expect(await db.backlink.count({ where: { fromNoteId: keptNoteId } })).toBe(1);
  });
});
