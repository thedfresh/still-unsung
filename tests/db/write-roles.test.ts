import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { applyChanges } from "@/lib/data/changes/apply";
import { previewChanges } from "@/lib/data/changes/preview";
import { previewUndo, undoAsAdmin } from "@/lib/data/changes/undo";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSetlist, addShow } from "../support/show-builder";

/**
 * The role is checked inside the write functions (HSA-288): the actor decides the path and the
 * limits, and an agent undoes only what an agent made.
 */
const db = getPrisma();
const own = { ownKnowledge: true };
let admin: CurrentUser;
let agent: CurrentUser;
let setId: number;
let segmentId: number;

const asAdmin = async () => admin;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin, agent } = await seedActors());
  const showId = await addShow({ slug: "1978-05-23", year: 1978 });
  const talk = { workId: null, delivery: "SPOKEN" };
  const setlist = await addSetlist(showId, (await db.setType.findFirstOrThrow()).id, [talk]);
  setId = setlist.setId;
  segmentId = setlist.segmentIds[0];
  await db.segment.update({ where: { id: segmentId }, data: { summary: "Old text." } });
});
afterAll(async () => {
  await db.$disconnect();
});

async function adminSetsSummary(summary: string): Promise<number> {
  const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
  const edits = [{ op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { summary } }];
  const result = await saveAdminChanges({ edits, evidence: own }, asAdmin);
  if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
  return result.changesetId;
}

async function agentSetsSummary(summary: string): Promise<number> {
  const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
  const edits = [{ op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { summary } }];
  const preview = await previewChanges(agent, { evidence: own, edits });
  const result = await applyChanges(agent, preview.token as string);
  if (!result.ok) throw new Error(`apply failed: ${JSON.stringify(result)}`);
  return result.changesetId;
}

describe("the role decides the path", () => {
  it("does not let an agent pass itself off as the admin", async () => {
    const kind = await db.subjectKind.create({ data: { name: "drinking" } });
    const edit = { op: "update", type: "SubjectKind", id: kind.id, rev: kind.rev, fields: { name: "x" } };
    // An old caller passed `path: "ADMIN"` with an agent's id. The path is ignored now.
    const input = { evidence: own, edits: [edit], path: "ADMIN" } as unknown as Parameters<typeof previewChanges>[1];
    const error = await previewChanges(agent, input).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "invalid_input" });
    expect(JSON.stringify(error)).toContain("Ask the user to change list values in the admin");
    expect((await db.subjectKind.findUniqueOrThrow({ where: { id: kind.id } })).name).toBe("drinking");
  });

  it("stores the path of the role, and lets the admin change a list value", async () => {
    const kind = await db.subjectKind.create({ data: { name: "drinking" } });
    const edit = { op: "update", type: "SubjectKind", id: kind.id, rev: kind.rev, fields: { name: "x" } };
    const preview = await previewChanges(admin, { evidence: own, edits: [edit] });
    expect(preview.warnings).toEqual([]);
    expect((await db.changeset.findUniqueOrThrow({ where: { id: preview.changesetId as number } })).path).toBe("ADMIN");
    const agentChange = await agentSetsSummary("From the agent.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: agentChange } })).path).toBe("MCP");
  });
});

describe("who may undo", () => {
  it("refuses an agent's undo of the admin's change, a list value included", async () => {
    const kind = await db.subjectKind.create({ data: { name: "drinking" } });
    const saved = await saveAdminChanges(
      { edits: [{ op: "update", type: "SubjectKind", id: kind.id, rev: kind.rev, fields: { name: "toasting" } }], evidence: own },
      asAdmin,
    );
    if (saved.status !== "saved") throw new Error("save failed");
    const preview = await previewUndo(agent, saved.changesetId);
    expect(preview.token).toBeNull();
    expect(preview.warnings.join(" ")).toContain("not made by an agent");
    expect((await db.subjectKind.findUniqueOrThrow({ where: { id: kind.id } })).name).toBe("toasting");
  });

  it("keeps a change made with path ADMIN out of an agent's reach after its author becomes an agent", async () => {
    const changeId = await adminSetsSummary("Admin text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).path).toBe("ADMIN");
    // The role changes later, straight in the database. The stored path does not change.
    await db.user.update({ where: { id: admin.id }, data: { role: "AGENT" } });
    const preview = await previewUndo(agent, changeId);
    expect(preview.token).toBeNull();
    expect(preview.warnings.join(" ")).toContain("not made by an agent");
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Admin text.");
  });

  it("lets an agent undo its own change", async () => {
    const changeId = await agentSetsSummary("Agent text.");
    const preview = await previewUndo(agent, changeId);
    expect(preview.warnings).toEqual([]);
    expect((await applyChanges(agent, preview.token as string)).ok).toBe(true);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
    expect((await db.changeset.findUniqueOrThrow({ where: { id: changeId } })).status).toBe("UNDONE");
  });

  it("lets the admin undo an agent's change and an admin's change", async () => {
    const agentChange = await agentSetsSummary("Agent text.");
    expect(await undoAsAdmin(admin, agentChange)).toMatchObject({ status: "undone" });
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
    const adminChange = await adminSetsSummary("Admin text.");
    expect(await undoAsAdmin(admin, adminChange)).toMatchObject({ status: "undone" });
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("Old text.");
  });

  it("restores a list value exactly when the admin undoes its change", async () => {
    const kind = await db.subjectKind.create({ data: { name: "drinking" } });
    const saved = await saveAdminChanges(
      { edits: [{ op: "update", type: "SubjectKind", id: kind.id, rev: kind.rev, fields: { name: "toasting" } }], evidence: own },
      asAdmin,
    );
    if (saved.status !== "saved") throw new Error("save failed");
    expect(await undoAsAdmin(admin, saved.changesetId)).toMatchObject({ status: "undone" });
    expect((await db.subjectKind.findUniqueOrThrow({ where: { id: kind.id } })).name).toBe("drinking");
  });
});

describe("the edit cap", () => {
  /** A show with one set and 52 segments (one from the setup): 54 records, so 54 deletes. */
  async function bigShowDeletes() {
    for (let i = 0; i < 51; i += 1) await addSegment(setId, `k${String(i).padStart(3, "0")}`, { workId: null, delivery: "SPOKEN" });
    const show = await db.show.findFirstOrThrow();
    const records = [
      ...(await db.segment.findMany({ select: { id: true, rev: true } })).map((r) => ({ type: "Segment", ...r })),
      { type: "Set", ...(await db.set.findFirstOrThrow({ select: { id: true, rev: true } })) },
      { type: "Show", id: show.id, rev: show.rev },
    ];
    return records.map((r) => ({ op: "delete", type: r.type, id: r.id, rev: r.rev }));
  }

  it("lets the admin delete a show with its parts in one save", async () => {
    const edits = await bigShowDeletes();
    expect(edits).toHaveLength(54);
    const result = await saveAdminChanges({ edits, evidence: own }, asAdmin);
    expect(result).toMatchObject({ status: "saved" });
    expect(await db.show.count()).toBe(0);
    expect(await db.segment.count()).toBe(0);
  });

  it("still stops an agent at 50 edits", async () => {
    const edits = await bigShowDeletes();
    const preview = await previewChanges(agent, { evidence: own, edits });
    expect(preview.token).toBeNull();
    expect(preview.warnings.join(" ")).toContain("The limit is 50");
    expect(await db.show.count()).toBe(1);
  });
});
