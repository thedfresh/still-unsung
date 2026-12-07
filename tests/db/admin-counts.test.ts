import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { adminCounts } from "@/lib/data/admin-counts";
import { discardPreview } from "@/lib/data/changes/apply";
import { discardDraft, listDrafts, saveDraft } from "@/lib/data/drafts";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";

// HSA-438: the rail badge is the open previews plus the admin's own kept drafts.

const db = getPrisma();
const own = { ownKnowledge: true };
let agentId: string;
let admin: { id: string; role: "ADMIN" };
let other: { id: string; role: "ADMIN" };
let showTypeId: number;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
  admin = { id: (await addUser({ email: "admin@example.test", role: "ADMIN" })).id, role: "ADMIN" };
  other = { id: (await addUser({ email: "other@example.test", role: "ADMIN" })).id, role: "ADMIN" };
  showTypeId = (await db.showType.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

const createShow = (year: number) => ({ op: "create", type: "Show", fields: { dateYear: year, showTypeId } });

describe("the admin counts", () => {
  it("is 0 when nothing waits", async () => {
    expect(await adminCounts(admin)).toEqual({ previews: 0, drafts: 0, total: 0 });
  });

  it("adds the open previews and the admin's own drafts, and no one else's", async () => {
    const first = await previewChanges(agentId, { evidence: own, edits: [createShow(1970)] });
    await previewChanges(agentId, { evidence: own, edits: [createShow(1971)] });
    await saveDraft(admin, { kind: "show", key: "12" }, { v: 1 });
    await saveDraft(admin, { kind: "work", key: "new-1" }, { v: 1 });
    await saveDraft(other, { kind: "show", key: "12" }, { v: 1 });
    expect(await adminCounts(admin)).toEqual({ previews: 2, drafts: 2, total: 4 });
    expect(await adminCounts(other)).toEqual({ previews: 2, drafts: 1, total: 3 });

    // A discard of a preview and of a draft lowers the count; the list agrees with the count.
    await discardPreview(admin, first.changesetId as number);
    await discardDraft(admin, { kind: "show", key: "12" });
    expect(await adminCounts(admin)).toEqual({ previews: 1, drafts: 1, total: 2 });
    expect((await listDrafts(admin)).map((d) => `${d.kind}:${d.key}`)).toEqual(["work:new-1"]);
  });

  it("does not count an expired preview", async () => {
    const made = await previewChanges(agentId, { evidence: own, edits: [createShow(1972)] });
    await db.changeset.update({ where: { id: made.changesetId as number }, data: { previewExpiresAt: new Date(Date.now() - 60_000) } });
    expect((await adminCounts(admin)).previews).toBe(0);
  });

  it("refuses a non-admin", async () => {
    await expect(adminCounts({ id: agentId, role: "AGENT" })).rejects.toMatchObject({ code: "forbidden" });
  });
});
