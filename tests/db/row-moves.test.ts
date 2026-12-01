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
import { breakBefore, joinWithAbove, relocate, removeRows, removeSet, stepRow, summarizeRemoval, summarizeSet } from "@/lib/shows/draft-moves";
import { resetDatabase } from "../support/reset-database";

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
  await db.show.create({ data: { id: showId, dateYear: 1980, dateMonth: 2, dateDay: 4 } });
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

describe("moving rows across sets", () => {
  it("saves a row moved to the next set, and the page reads it back there", async () => {
    await saveDraft((d) => stepRow(d, `seg-${rows[2]}`, 1));
    const after = await load();
    expect(after.sets[0].segments.map((s) => s.id)).toEqual([rows[0], rows[1]]);
    expect(after.sets[1].segments.map((s) => s.id)).toEqual([rows[2]]);
  });

  it("saves ticked rows moved before a row of another set, in order", async () => {
    await saveDraft((d) => stepRow(d, `seg-${rows[2]}`, 1));
    await saveDraft((d) => relocate(d, [`seg-${rows[1]}`, `seg-${rows[0]}`], { setKey: `set-${sets[1]}`, at: { kind: "before", key: `seg-${rows[2]}` } }));
    const after = await load();
    expect(after.sets[0].segments).toHaveLength(0);
    expect(after.sets[1].segments.map((s) => s.id)).toEqual([rows[0], rows[1], rows[2]]);
  });

  it("saves a setbreak: a new set between the sets takes the rows after the break", async () => {
    const types = (await load()).setTypes;
    await saveDraft((d) => breakBefore(d, `seg-${rows[1]}`, types));
    const after = await load();
    expect(after.sets).toHaveLength(3);
    expect(after.sets.map((s) => s.segments.map((x) => x.id))).toEqual([[rows[0]], [rows[1], rows[2]], []]);
    expect(after.sets.map((s) => s.id)).toContain(sets[1]);
    expect(after.sets[2].id).toBe(sets[1]);
  });

  it("saves a set's band and reason, and joins a set with the set above in one changeset", async () => {
    const band = await db.band.create({ data: { id: await entity("BAND"), name: "Invented Band" } });
    const reason = await db.incompleteReason.findFirstOrThrow({ orderBy: { id: "asc" } });
    await saveDraft((d) => ({ ...d, sets: d.sets.map((s, i) => (i === 1 ? { ...s, band: { id: band.id, label: band.name }, incompleteReasonId: reason.id } : s)) }));
    const stored = (await load()).sets[1];
    expect(stored.band?.id).toBe(band.id);
    expect(stored.incompleteReasonId).toBe(reason.id);
    await saveDraft((d) => stepRow(d, `seg-${rows[2]}`, 1));
    const before = await db.changeset.count();
    await saveDraft((d) => joinWithAbove(d, `set-${sets[1]}`));
    expect(await db.changeset.count()).toBe(before + 1);
    const after = await load();
    expect(after.sets.map((s) => s.id)).toEqual([sets[0]]);
    expect(after.sets[0].segments.map((s) => s.id)).toEqual([rows[0], rows[1], rows[2]]);
  });

  it("deletes a set with its rows and what hangs from them in one changeset", async () => {
    const note = await db.note.create({ data: { body: "A remark about row one." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: rows[0] } });
    const stored = await load();
    expect(summarizeSet(draftOfData(stored), `set-${sets[0]}`)).toEqual({ rows: 3, attached: ["1 note"] });
    const before = await db.changeset.count();
    await saveDraft((d) => removeSet(d, `set-${sets[0]}`));
    expect(await db.changeset.count()).toBe(before + 1);
    expect((await load()).sets.map((s) => s.id)).toEqual([sets[1]]);
    expect(await db.segment.count({ where: { setId: sets[0] } })).toBe(0);
    expect(await db.note.count({ where: { id: note.id } })).toBe(0);
    expect(await db.entity.count({ where: { id: sets[0] } })).toBe(0);
  });
});

describe("deleting rows", () => {
  it("deletes a row with nothing attached", async () => {
    await saveDraft((d) => removeRows(d, [`seg-${rows[1]}`]));
    expect((await load()).sets[0].segments.map((s) => s.id)).toEqual([rows[0], rows[2]]);
    expect(await db.entity.count({ where: { id: rows[1] } })).toBe(0);
  });

  it("deletes a row with a note, a citation and a lineup entry in one changeset, and lists them first", async () => {
    const note = await db.note.create({ data: { body: "A remark about row two." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: rows[1] } });
    const shared = await db.note.create({ data: { body: "A remark kept on another row." } });
    await db.noteAttachment.create({ data: { noteId: shared.id, entityId: rows[1] } });
    await db.noteAttachment.create({ data: { noteId: shared.id, entityId: rows[0] } });
    const person = await entity("PERSON");
    await db.person.create({ data: { id: person, name: "Invented Guest", key: "invented-guest" } });
    const lineup = await entity("LINEUP_ENTRY");
    await db.lineupEntry.create({ data: { id: lineup, segmentId: rows[1], personId: person } });
    await db.citation.create({ data: { entityId: rows[1], contributorId: person, place: "page 2" } });

    const stored = await load();
    const base = draftOfData(stored);
    expect(summarizeRemoval(base, [`seg-${rows[1]}`]).attached).toEqual(["1 lineup entry", "1 citation", "2 notes"]);

    const changeSets = await db.changeset.count();
    await saveDraft((d) => removeRows(d, [`seg-${rows[1]}`]));
    expect(await db.changeset.count()).toBe(changeSets + 1);
    expect(await db.segment.count({ where: { id: rows[1] } })).toBe(0);
    expect(await db.lineupEntry.count()).toBe(0);
    expect(await db.citation.count()).toBe(0);
    expect(await db.note.findUnique({ where: { id: note.id } })).toBeNull();
    // A note that another row also uses stays, with its other attachment.
    expect(await db.note.findUnique({ where: { id: shared.id } })).not.toBeNull();
    expect(await db.noteAttachment.count({ where: { noteId: shared.id } })).toBe(1);
  });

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

  it("deletes a container with its children and what hangs from the children", async () => {
    await db.segment.update({ where: { id: rows[2] }, data: { parentId: rows[1] } });
    const note = await db.note.create({ data: { body: "A remark on the child." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: rows[2] } });
    await saveDraft((d) => removeRows(d, [`seg-${rows[1]}`]));
    expect((await load()).sets[0].segments.map((s) => s.id)).toEqual([rows[0]]);
    expect(await db.note.count()).toBe(0);
  });
});
