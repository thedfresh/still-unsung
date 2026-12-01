import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { applyChanges } from "@/lib/data/changes/apply";
import { listChangesets } from "@/lib/data/changes/list";
import { dryRunUndo, previewUndo, undoAsAdmin } from "@/lib/data/changes/undo";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let admin: CurrentUser;
let agentId: string;
let sourceId: number;
let setId: number;
let segmentId: number;

const own = { ownKnowledge: true };
const asAdmin = async () => admin;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const adminRow = await addUser({ email: "admin@example.test", role: "ADMIN" });
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
  admin = { id: adminRow.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const source = await db.entity.create({ data: { kind: "SOURCE" } });
  await db.source.create({ data: { id: source.id, key: "k1", title: "Synthetic notebook" } });
  sourceId = source.id;
  const show = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id: show.id, dateYear: 1978, dateMonth: 5, dateDay: 23 } });
  const set = await db.entity.create({ data: { kind: "SET" } });
  await db.set.create({ data: { id: set.id, showId: show.id, position: 1, setTypeId: (await db.setType.findFirstOrThrow()).id } });
  setId = set.id;
  const segment = await db.entity.create({ data: { kind: "SEGMENT" } });
  await db.segment.create({ data: { id: segment.id, setId, sortKey: "a", delivery: "SPOKEN", summary: "Old text." } });
  segmentId = segment.id;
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
  const result = await undoAsAdmin(admin.id, changesetId);
  if (result.status !== "undone") throw new Error(`undo refused: ${result.messages.join(" ")}`);
  return result.changesetId;
}

describe("undo of a changeset", () => {
  it("puts back the old values of an update, and the undo is a changeset of its own", async () => {
    const before = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const changeId = await setSummary("New text.");
    const undoId = await undo(changeId);
    const after = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    expect(after.summary).toBe("Old text.");
    expect(after.rev).toBe(before.rev + 2);
    const original = await db.changeset.findUniqueOrThrow({ where: { id: changeId } });
    expect(original.status).toBe("UNDONE");
    expect(original.undoneAt).not.toBeNull();
    const undone = await db.changeset.findUniqueOrThrow({ where: { id: undoId }, include: { items: true } });
    expect(undone).toMatchObject({ status: "APPLIED", path: "ADMIN", userId: admin.id, undoesId: changeId, isPublic: false });
    expect(undone.items).toHaveLength(1);
    expect(undone.items[0]).toMatchObject({ tableName: "segments", recordId: segmentId, action: "UPDATE" });
    const page = await listChangesets(1);
    expect(page.changes.map((c) => [c.id, c.status, c.undoesId])).toEqual([
      [undoId, "APPLIED", changeId],
      [changeId, "UNDONE", null],
    ]);
  });

  it("deletes a record the change created", async () => {
    const changeId = await save([{ op: "create", type: "Segment", after: segmentId, fields: { setId, delivery: "SPOKEN", summary: "Inserted." } }]);
    const item = await db.changesetItem.findFirstOrThrow({ where: { changesetId: changeId, tableName: "segments" } });
    expect(await db.segment.count({ where: { id: item.recordId } })).toBe(1);
    const undoId = await undo(changeId);
    expect(await db.segment.count({ where: { id: item.recordId } })).toBe(0);
    expect(await db.entity.count({ where: { id: item.recordId } })).toBe(0);
    expect((await db.changesetItem.findFirstOrThrow({ where: { changesetId: undoId } })).action).toBe("DELETE");
  });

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
    const result = await undoAsAdmin(admin.id, first);
    expect(result.status).toBe("refused");
    if (result.status !== "refused") return;
    expect(result.messages.join(" ")).toContain(`change ${second}`);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Second.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: first } })).status).toBe("APPLIED");
    expect(await db.changeset.count({ where: { undoesId: { not: null } } })).toBe(0);
    // The dry run for the confirm page says the same, and the later change can still be undone first.
    expect((await dryRunUndo(first)).messages.join(" ")).toContain(`change ${second}`);
    await undo(second);
    await undo(first);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
  });

  it("refuses to delete a created record that now has attachments", async () => {
    const changeId = await save([{ op: "create", type: "Segment", after: segmentId, fields: { setId, delivery: "SPOKEN", summary: "Inserted." } }]);
    const created = (await db.changesetItem.findFirstOrThrow({ where: { changesetId: changeId, tableName: "segments" } })).recordId;
    await save([{ op: "create", type: "Citation", fields: { entityId: created, sourceId, aspect: "SEGMENT_IDENTIFICATION" } }]);
    const result = await undoAsAdmin(admin.id, changeId);
    expect(result.status).toBe("refused");
    if (result.status !== "refused") return;
    expect(result.messages.join(" ")).toContain("cannot be deleted");
    expect(await db.segment.count({ where: { id: created } })).toBe(1);
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("APPLIED");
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

  it("refuses to undo a change twice", async () => {
    const changeId = await setSummary("New text.");
    await undo(changeId);
    const again = await undoAsAdmin(admin.id, changeId);
    expect(again).toMatchObject({ status: "refused" });
    expect((again as { messages: string[] }).messages.join(" ")).toContain("already undone");
  });

  it("works through preview and apply with a token, as the MCP tool does", async () => {
    const changeId = await setSummary("New text.");
    const preview = await previewUndo(agentId, changeId);
    expect(preview.warnings).toEqual([]);
    expect(preview.token).toMatch(/^suprev_/);
    expect(preview.items).toHaveLength(1);
    // A preview writes nothing.
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("New text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("APPLIED");
    const applied = await applyChanges(agentId, preview.token as string);
    expect(applied.ok).toBe(true);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("UNDONE");
    // The token works once.
    await expect(applyChanges(agentId, preview.token as string)).rejects.toMatchObject({ code: "not_found" });
  });

  it("undoes an update of a show after the items went through the database (jsonb reorders keys)", async () => {
    const show = await db.show.findFirstOrThrow();
    const changeId = await save([{ op: "update", type: "Show", id: show.id, rev: show.rev, fields: { billedAs: "Billed name" } }]);
    // Read the stored item back: jsonb keeps its own key order, not the order the code wrote.
    const item = await db.changesetItem.findFirstOrThrow({ where: { changesetId: changeId } });
    expect((item.after as { billedAs: string }).billedAs).toBe("Billed name");
    await undo(changeId);
    expect((await db.show.findUniqueOrThrow({ where: { id: show.id } })).billedAs).toBeNull();
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("UNDONE");
  });

  it("saves the preview with the evidence of the change it undoes", async () => {
    const changeId = await setSummary("New text.");
    const preview = await previewUndo(agentId, changeId);
    expect(preview.changesetId).not.toBeNull();
    const saved = await db.changeset.findUniqueOrThrow({ where: { id: preview.changesetId as number } });
    const original = await db.changeset.findUniqueOrThrow({ where: { id: changeId } });
    expect(saved.status).toBe("PREVIEWED");
    expect({ s: saved.sourceId, r: saved.recordingId, c: saved.contributorId, o: saved.ownKnowledge }).toEqual({
      s: original.sourceId,
      r: original.recordingId,
      c: original.contributorId,
      o: original.ownKnowledge,
    });
  });

  it("gives warnings and no token when the preview is refused", async () => {
    const first = await setSummary("First.");
    await setSummary("Second.");
    const preview = await previewUndo(agentId, first);
    expect(preview.token).toBeNull();
    expect(preview.warnings.length).toBeGreaterThan(0);
  });

  it("refuses at apply when a record changed between the preview and the apply", async () => {
    const changeId = await setSummary("New text.");
    const preview = await previewUndo(agentId, changeId);
    await setSummary("Newer text.");
    const applied = await applyChanges(agentId, preview.token as string);
    expect(applied).toMatchObject({ ok: false, reason: "blocked" });
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Newer text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("APPLIED");
  });
});
