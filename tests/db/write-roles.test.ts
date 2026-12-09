import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { previewChanges } from "@/lib/data/changes/preview";
import { previewUndo } from "@/lib/data/changes/undo";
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
});

describe("no edit cap (HSA-457)", () => {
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

  it("lets an agent send more than 50 edits in one call", async () => {
    const edits = await bigShowDeletes();
    expect(edits.length).toBeGreaterThan(50);
    const preview = await previewChanges(agent, { evidence: own, edits });
    expect(preview.warnings).toEqual([]);
    expect(preview.token).not.toBeNull();
    expect(await db.show.count()).toBe(1);
  });
});
