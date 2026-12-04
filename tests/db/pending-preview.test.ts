import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { applyPendingPreview } from "@/lib/data/changes/admin-save";
import { applyPreviewById, discardPreview } from "@/lib/data/changes/apply";
import { getPendingPreview, listPendingPreviews } from "@/lib/data/changes/pending";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
const own = { ownKnowledge: true };
let agentId: string;
let showTypeId: number;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
  showTypeId = (await db.showType.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

const createShow = (year: number) => ({ op: "create", type: "Show", fields: { dateYear: year, showTypeId } });



async function rowCounts() {
  return [await db.show.count(), await db.entity.count(), await db.changesetItem.count(), await db.changeset.count()];
}

describe("pending preview page (HSA-169)", () => {

  it("lists open previews newest first, with counts", async () => {
    const first = await previewChanges(agentId, { evidence: own, edits: [createShow(1970)] });
    const second = await previewChanges(agentId, { evidence: own, edits: [createShow(1971)] });
    const lines = await listPendingPreviews();
    expect(lines.map((l) => l.id)).toEqual([second.changesetId, first.changesetId]);
    expect(lines[0].counts).toBe("Added 1 show.");
  });

  it("lets the admin apply an agent's open preview, and discard another, which then saves nothing", async () => {
    const admin = { id: (await addUser({ email: "admin@example.test", role: "ADMIN" })).id, role: "ADMIN" as const };
    const kept = await previewChanges(agentId, { evidence: own, edits: [createShow(1974)] });
    const dropped = await previewChanges(agentId, { evidence: own, edits: [createShow(1975)] });
    await expect(discardPreview({ id: agentId, role: "AGENT" }, dropped.changesetId as number)).rejects.toMatchObject({ code: "forbidden" });

    const applied = await applyPreviewById(admin, kept.changesetId as number);
    expect(applied).toMatchObject({ ok: true, changesetId: kept.changesetId });
    await discardPreview(admin, dropped.changesetId as number);
    expect((await getPendingPreview(dropped.changesetId as number))?.state).toBe("discarded");
    await expect(applyChanges(agentId, dropped.token as string)).rejects.toMatchObject({ code: "not_found" });
    expect((await db.show.findMany({ select: { dateYear: true } })).map((s) => s.dateYear)).toEqual([1974]);
    expect((await db.changeset.findUniqueOrThrow({ where: { id: kept.changesetId as number } })).userId).toBe(agentId);
  });

  it("gives the reasons when the admin's apply of an agent preview is refused (HSA-323)", async () => {
    const admin = { id: (await addUser({ email: "admin2@example.test", role: "ADMIN" })).id, email: "admin2@example.test", name: null, role: "ADMIN" as const, via: "session" as const };
    const created = await previewChanges(agentId, { evidence: own, edits: [createShow(1977)] });
    await applyChanges(agentId, created.token as string);
    const showId = (await db.show.findFirstOrThrow({ where: { dateYear: 1977 } })).id;
    const edit = await previewChanges(agentId, { evidence: own, edits: [{ op: "update", type: "Show", id: showId, rev: 1, fields: { eventName: "First" } }] });
    await db.show.update({ where: { id: showId }, data: { eventName: "Second", rev: { increment: 1 } } });

    const refused = await applyPendingPreview(edit.changesetId as number, async () => admin);
    expect(refused.status).toBe("conflict");
    if (refused.status !== "conflict") throw new Error("not a conflict");
    expect(refused.messages.join(" ")).toContain("changed since you opened it");
    // The refused apply used the token: the page reads it as used, and a new preview is needed.
    expect((await getPendingPreview(edit.changesetId as number))?.state).toBe("used");
  });

  it("discards an open preview in one write, and refuses to discard one that is not open (HSA-323)", async () => {
    const admin = { id: (await addUser({ email: "admin3@example.test", role: "ADMIN" })).id, role: "ADMIN" as const };
    const open = await previewChanges(agentId, { evidence: own, edits: [createShow(1978)] });
    await discardPreview(admin, open.changesetId as number);
    const row = await db.changeset.findUniqueOrThrow({ where: { id: open.changesetId as number } });
    expect(row.previewToken).toBeNull();
    expect(row.plan).toBeNull();
    expect(row.previewExpiresAt!.getTime()).toBeLessThanOrEqual(Date.now());
    await expect(discardPreview(admin, open.changesetId as number)).rejects.toMatchObject({ code: "not_found" });

    const applied = await previewChanges(agentId, { evidence: own, edits: [createShow(1979)] });
    await applyChanges(agentId, applied.token as string);
    await expect(discardPreview(admin, applied.changesetId as number)).rejects.toMatchObject({ code: "not_found" });
    expect((await getPendingPreview(applied.changesetId as number))?.state).toBe("applied");
  });

  it("reads an expired preview as expired and an applied one as applied, and lists neither", async () => {
    const expired = await previewChanges(agentId, { evidence: own, edits: [createShow(1972)] });
    await db.changeset.update({ where: { id: expired.changesetId as number }, data: { previewExpiresAt: new Date(Date.now() - 60_000) } });
    const applied = await previewChanges(agentId, { evidence: own, edits: [createShow(1973)] });
    await applyChanges(agentId, applied.token as string);
    const before = await rowCounts();
    const page = await getPendingPreview(expired.changesetId as number);
    expect(page?.state).toBe("expired");
    expect(page?.readout).toBeNull();
    expect((await getPendingPreview(applied.changesetId as number))?.state).toBe("applied");
    expect(await getPendingPreview(999_999)).toBeNull();
    expect(await rowCounts()).toEqual(before);
    expect(await listPendingPreviews()).toEqual([]);
  });
});
