import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { getShowEditData } from "@/lib/data/shows/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { removeRows, summarizeRemoval } from "@/lib/shows/draft-moves";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;
let showId: number;
let sets: number[];
let rows: number[];

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

async function entity(kind: "BAND" | "SET" | "SEGMENT" | "PERSON" | "LINEUP_ENTRY" | "SHOW" | "REFERENCE"): Promise<number> {
  return (await db.entity.create({ data: { kind } })).id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  showId = await entity("SHOW");
  await db.show.create({ data: { id: showId, dateYear: 1980, dateMonth: 2, dateDay: 4, showTypeId: await showTypeId() } });
  const types = await db.setType.findMany({ orderBy: { id: "asc" }, take: 2 });
  sets = [];
  for (const [i, type] of types.entries()) {
    const id = await entity("SET");
    await db.set.create({ data: { id, showId, position: i + 1, setTypeId: type.id } });
    sets.push(id);
  }
  rows = [];
  for (const [i, key] of ["a", "b", "c"].entries()) {
    const id = await entity("SEGMENT");
    await db.segment.create({ data: { id, setId: sets[0], sortKey: key, summary: `Invented row ${i + 1}` } });
    rows.push(id);
  }
});
afterAll(async () => {
  await db.$disconnect();
});

const load = async () => (await getShowEditData(showId))!;

async function saveDraft(change: (doc: ReturnType<typeof draftOfData>) => ReturnType<typeof draftOfData>) {
  const stored = await load();
  const base = draftOfData(stored);
  const changes = buildChanges(base, change(base), stored.setTypes, stored.defaultWorkKindId);
  expect(changes.find((c) => c.error)).toBeUndefined();
  const before = await db.changeset.count();
  const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: { ownKnowledge: true } }, asAdmin);
  expect(result.status, JSON.stringify(result)).toBe("saved");
  expect(await db.changeset.count()).toBe(before + 1);
}

describe("deleting rows", () => {

  it("deletes a row whose lineup entries have instruments, a note and a citation, in one changeset", async () => {
    const person = await entity("PERSON");
    await db.person.create({ data: { id: person, name: "Invented Guest", key: "invented-guest" } });
    const instruments = await db.instrument.findMany({ orderBy: { id: "asc" }, take: 2 });
    const entries: number[] = [];
    for (let i = 0; i < 2; i += 1) {
      const lineup = await entity("LINEUP_ENTRY");
      await db.lineupEntry.create({ data: { id: lineup, segmentId: rows[1], personId: person } });
      for (const instrument of instruments) await db.lineupInstrument.create({ data: { lineupEntryId: lineup, instrumentId: instrument.id } });
      entries.push(lineup);
    }
    const note = await db.note.create({ data: { body: "A remark about the guest." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: entries[0] } });
    await db.citation.create({ data: { entityId: entries[1], contributorId: person, place: "page 3" } });
    // A reference from the row, a reference to it, and a citation on the row itself.
    const kind = await db.referenceKind.findFirstOrThrow({ orderBy: { id: "asc" } });
    const refFrom = await entity("REFERENCE");
    await db.reference.create({ data: { id: refFrom, fromId: rows[1], toId: rows[0], referenceKindId: kind.id } });
    const refTo = await entity("REFERENCE");
    await db.reference.create({ data: { id: refTo, fromId: rows[0], toId: rows[1], referenceKindId: kind.id } });
    const refKept = await entity("REFERENCE");
    await db.reference.create({ data: { id: refKept, fromId: rows[0], toId: sets[0], referenceKindId: kind.id } });
    await db.citation.create({ data: { entityId: rows[1], contributorId: person, place: "page 1" } });

    const base = draftOfData(await load());
    expect(summarizeRemoval(base, [`seg-${rows[1]}`]).attached).toEqual(["2 lineup entries with 4 instruments", "2 citations", "2 references", "1 note"]);

    const changeSets = await db.changeset.count();
    await saveDraft((d) => removeRows(d, [`seg-${rows[1]}`]));
    expect(await db.changeset.count()).toBe(changeSets + 1);
    expect(await db.segment.count({ where: { id: rows[1] } })).toBe(0);
    expect(await db.lineupEntry.count()).toBe(0);
    expect(await db.lineupInstrument.count()).toBe(0);
    expect(await db.citation.count()).toBe(0);
    expect(await db.noteAttachment.count()).toBe(0);
    expect(await db.note.findUnique({ where: { id: note.id } })).toBeNull();
    expect((await db.reference.findMany({ select: { id: true } })).map((r) => r.id)).toEqual([refKept]);
  });
});
