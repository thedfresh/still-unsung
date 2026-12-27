import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { listChangesets } from "@/lib/data/changes/list";
import { changeDetails, recentChanges } from "@/lib/data/changes/recent";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";

const db = getPrisma();
let admin: CurrentUser;
let sourceId: number;
let setId: number;
let segmentId: number;

const asUser = (user: CurrentUser) => async (roles: readonly Role[]) => {
  if (!roles.includes(user.role)) throw new AppError("forbidden");
  return user;
};
const own = { ownKnowledge: true };

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin, sourceId, setId, segmentId } = await seedAdminSegment(db));
});
afterAll(async () => {
  await db.$disconnect();
});

describe("saveAdminChanges", () => {
  it("writes one ADMIN changeset with the user, the evidence and the items", async () => {
    const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const result = await saveAdminChanges(
      { edits: [{ op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { summary: "New text." } }], evidence: { sourceId, place: "page 4" } },
      asUser(admin),
    );
    expect(result.status).toBe("saved");
    const after = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    expect(after.summary).toBe("New text.");
    expect(after.rev).toBe(segment.rev + 1);
    const sets = await db.changeset.findMany({ include: { items: true } });
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ path: "ADMIN", status: "APPLIED", userId: admin.id, sourceId, place: "page 4", previewToken: null });
    expect(sets[0].items).toHaveLength(1);
    expect(sets[0].items[0]).toMatchObject({ tableName: "segments", recordId: segmentId, action: "UPDATE" });
    expect(sets[0].items[0].before).toMatchObject({ summary: "Old text." });
    const page = await listChangesets(1);
    expect(page.changes[0]).toMatchObject({ path: "ADMIN", userEmail: "admin@example.test" });
    expect(page.changes[0].evidence).toContain("Synthetic notebook");
  });

  it("is in the agent's list of changes, with its detail (list_changes)", async () => {
    const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const result = await saveAdminChanges({ edits: [{ op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { summary: "New text." } }], evidence: own }, asUser(admin));
    if (result.status !== "saved") throw new Error("not saved");
    const [line] = await recentChanges();
    expect(line).toMatchObject({ id: result.changesetId, state: "applied", who: "admin@example.test" });
    // The line names the show that the segment belongs to.
    expect(line.shows).toHaveLength(1);
    const [detail] = await changeDetails([result.changesetId]);
    expect(detail).toContain("by admin@example.test");
    expect(detail).toContain("Old text.");
    expect(detail).toContain("New text.");
  });

  it("writes nothing and returns both versions when the rev is stale", async () => {
    const segment = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const edit = (summary: string) => ({ op: "update", type: "Segment", id: segmentId, rev: segment.rev, fields: { summary } });
    expect((await saveAdminChanges({ edits: [edit("First tab.")], evidence: own }, asUser(admin))).status).toBe("saved");
    const result = await saveAdminChanges({ edits: [edit("Stale tab.")], evidence: own }, asUser(admin));
    expect(result.status).toBe("conflict");
    if (result.status !== "conflict") return;
    expect(result.messages[0]).toContain(`Segment ${segmentId} changed since you opened it`);
    expect(result.conflicts[0].yours).toEqual([{ field: "summary", value: "“Stale tab.”" }]);
    expect(result.conflicts[0].stored).toEqual([{ field: "summary", value: "“First tab.”" }]);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).summary).toBe("First tab.");
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(1);
  });

  it("creates a segment and a record that points at it in one save", async () => {
    const result = await saveAdminChanges(
      {
        edits: [
          { op: "create", type: "Segment", ref: "new", after: segmentId, fields: { setId, delivery: "SPOKEN", summary: "Inserted." } },
          { op: "create", type: "Citation", fields: { entityId: { ref: "new" }, sourceId, aspect: "SEGMENT_IDENTIFICATION" } },
        ],
        evidence: own,
      },
      asUser(admin),
    );
    expect(result.status).toBe("saved");
    const created = await db.segment.findFirstOrThrow({ where: { summary: "Inserted." } });
    expect(await db.citation.count({ where: { entityId: created.id } })).toBe(1);
    expect(await db.changeset.count({ where: { path: "ADMIN" } })).toBe(1);
  });
});
