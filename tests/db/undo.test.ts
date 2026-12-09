import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { applyChanges } from "@/lib/data/changes/apply";
import { dryRunUndo, previewUndo, undoAsAdmin } from "@/lib/data/changes/undo";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";

const db = getPrisma();
let admin: CurrentUser;
let setId: number;
let segmentId: number;

const own = { ownKnowledge: true };
const asAdmin = async () => admin;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin, setId, segmentId } = await seedAdminSegment(db));
});
afterAll(async () => {
  await db.$disconnect();
});

/** Save one admin change and return its changeset ID. */
async function save(edits: unknown[]): Promise<number> {
  const result = await saveAdminChanges({ edits, evidence: own }, asAdmin);
  if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
  return result.changesetId;
}

async function setSummary(summary: string): Promise<number> {
  const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
  return save([{ op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { summary } }]);
}

async function undo(changesetId: number) {
  const result = await undoAsAdmin(admin, changesetId);
  if (result.status !== "undone") throw new Error(`undo refused: ${result.messages.join(" ")}`);
  return result.changesetId;
}

describe("undo of a changeset", () => {

  it("brings a deleted record back with the same ID and the old values", async () => {
    const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const changeId = await save([{ op: "delete", type: "Segment", id: segmentId, rev: segment.rev }]);
    expect(await db.segment.count({ where: { id: segmentId } })).toBe(0);
    const undoId = await undo(changeId);
    const back = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    expect(back).toMatchObject({ setId, sortKey: "a", delivery: "SPOKEN", summary: "Old text." });
    expect(back.rev).toBeGreaterThan(segment.rev);
    expect(await db.entity.count({ where: { id: segmentId, kind: "SEGMENT" } })).toBe(1);
    expect((await db.changesetItem.findFirstOrThrow({ where: { changesetId: undoId } })).action).toBe("CREATE");
  });

  it("undoes a whole changeset of several records, never part of one", async () => {
    const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const changeId = await save([
      { op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { summary: "Changed." } },
      { op: "create", type: "Segment", after: segmentId, fields: { setId, delivery: "SPOKEN", summary: "Added." } },
    ]);
    await undo(changeId);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
    expect(await db.segment.count()).toBe(1);
  });

  it("refuses when a later change touched the same record, and names that change", async () => {
    const first = await setSummary("First.");
    const second = await setSummary("Second.");
    const result = await undoAsAdmin(admin, first);
    expect(result.status).toBe("refused");
    if (result.status !== "refused") return;
    expect(result.messages.join(" ")).toContain(`change ${second}`);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Second.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: first } })).status).toBe("APPLIED");
    expect(await db.changeset.count({ where: { undoesId: { not: null } } })).toBe(0);
    // The dry run for the confirm page says the same, and the later change can still be undone first.
    expect((await dryRunUndo(admin, first)).messages.join(" ")).toContain(`change ${second}`);
    await undo(second);
    await undo(first);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
  });

  it("still undoes a change after a column was added to the table, and leaves the other columns alone", async () => {
    const changeId = await setSummary("New text.");
    // The stored states hold no `delivery`, as if the column came later; the record gets a new value in it by hand.
    await db.$executeRaw`UPDATE changeset_items SET "before" = "before" - 'delivery', "after" = "after" - 'delivery' WHERE "changesetId" = ${changeId}`;
    await db.segment.update({ where: { id: segmentId }, data: { delivery: "SUNG" } });
    await undo(changeId);
    expect(await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).toMatchObject({ summary: "Old text.", delivery: "SUNG" });
  });

  it("restores a deleted record from a stored row that lacks a later column: the column takes its default", async () => {
    const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const changeId = await save([{ op: "delete", type: "Segment", id: segmentId, rev: segment.rev }]);
    await db.$executeRaw`UPDATE changeset_items SET "before" = "before" - 'delivery' WHERE "changesetId" = ${changeId}`;
    await undo(changeId);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
  });

  it("refuses in plain words when a stored column no longer exists", async () => {
    const changeId = await setSummary("New text.");
    await db.$executeRaw`UPDATE changeset_items SET "before" = jsonb_set("before", '{oldColumn}', '"x"'), "after" = jsonb_set("after", '{oldColumn}', '"y"') WHERE "changesetId" = ${changeId}`;
    const result = await undoAsAdmin(admin, changeId);
    expect(result.status).toBe("refused");
    if (result.status !== "refused") return;
    expect(result.messages.join(" ")).toContain("a column the table no longer has");
    expect(result.messages.join(" ")).not.toContain("internal");
  });

  it("refuses when a raw update changed the same field outside the change history", async () => {
    const changeId = await setSummary("New text.");
    await db.$executeRaw`UPDATE segments SET summary = 'Edited by hand.' WHERE id = ${segmentId}`;
    const result = await undoAsAdmin(admin, changeId);
    expect(result.status).toBe("refused");
    if (result.status !== "refused") return;
    expect(result.messages.join(" ")).toContain("but no change records it");
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Edited by hand.");
  });

  it("undoes when a raw update changed another column, and keeps that column's value", async () => {
    const changeId = await setSummary("New text.");
    await db.$executeRaw`UPDATE segments SET delivery = 'SUNG' WHERE id = ${segmentId}`;
    await undo(changeId);
    expect(await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).toMatchObject({ summary: "Old text.", delivery: "SUNG" });
  });

  it("allows a break the stored state already had: a deleted rendition with no description (rule 30) comes back", async () => {
    const id = (await db.entity.create({ data: { kind: "RENDITION" } })).id;
    await db.rendition.create({ data: { id, segmentId } });
    const rendition = await db.rendition.findUniqueOrThrow({ where: { id } });
    const changeId = await save([{ op: "delete", type: "Rendition", id, rev: rendition.rev }]);
    expect(await db.rendition.count({ where: { id } })).toBe(0);
    await undo(changeId);
    expect(await db.rendition.findUniqueOrThrow({ where: { id } })).toMatchObject({ segmentId, description: null });
  });

  it("refuses a break the undo makes, in the rule's words: it puts back an event kind on a show that lost its name outside the history", async () => {
    const kind = await db.eventKind.create({ data: { name: "Test festival" } });
    const showId = (await db.set.findUniqueOrThrow({ where: { id: setId } })).showId;
    await db.show.update({ where: { id: showId }, data: { eventName: "Test event", eventKindId: kind.id } });
    const show = await db.show.findUniqueOrThrow({ where: { id: showId } });
    const changeId = await save([{ op: "update", type: "Show", id: showId, rev: show.rev, fields: { eventKindId: null } }]);
    // The stored state is valid (name and kind). The name goes by hand, a column the change did not touch.
    await db.$executeRaw`UPDATE shows SET "eventName" = NULL WHERE id = ${showId}`;
    const result = await undoAsAdmin(admin, changeId);
    expect(result.status).toBe("refused");
    if (result.status !== "refused") return;
    expect(result.messages.join(" ")).toContain(`Show ${showId} has an event kind but no event name`);
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).eventKindId).toBeNull();
  });

  it("undoes an undo: the first change applies again and counts as applied", async () => {
    const changeId = await setSummary("New text.");
    const undoId = await undo(changeId);
    const redoId = await undo(undoId);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("New text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: undoId } })).status).toBe("UNDONE");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("APPLIED");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).undoneAt).toBeNull();
    expect((await db.changeset.findUniqueOrThrow({ where: { id: redoId } })).undoesId).toBe(undoId);
  });

  it("works through preview and apply with a token, as the MCP tool does", async () => {
    const changeId = await setSummary("New text.");
    const preview = await previewUndo(admin, changeId);
    expect(preview.warnings).toEqual([]);
    expect(preview.token).toMatch(/^suprev_/);
    expect(preview.items).toHaveLength(1);
    // A preview writes nothing.
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("New text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("APPLIED");
    const applied = await applyChanges(admin, preview.token as string);
    expect(applied.ok).toBe(true);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("UNDONE");
    // The token works once.
    await expect(applyChanges(admin, preview.token as string)).rejects.toMatchObject({ code: "not_found" });
  });
});
