import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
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
