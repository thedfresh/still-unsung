import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { applyPendingPreview, previewAdminChanges } from "@/lib/data/changes/admin-save";
import { applyPreviewById, discardPreview } from "@/lib/data/changes/apply";
import { getPendingPreview, listPendingPreviews, openProposalsForShow, proposalNamesShow, requireProposalOnShow } from "@/lib/data/changes/pending";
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

  it("finds an agent's open proposals on one show, with the records they write, and never another show's or an admin's preview (HSA-232)", async () => {
    const admin = { id: (await addUser({ email: "admin4@example.test", role: "ADMIN" })).id, role: "ADMIN" as const };
    for (const year of [1980, 1981]) {
      const made = await previewChanges(agentId, { evidence: own, edits: [createShow(year)] });
      await applyChanges(agentId, made.token as string);
    }
    const [mine, other] = await db.show.findMany({ orderBy: { dateYear: "asc" }, select: { id: true } });
    const setTypeId = (await db.setType.findFirstOrThrow()).id;
    const edit = await previewChanges(agentId, {
      evidence: own,
      edits: [
        { op: "update", type: "Show", id: mine.id, rev: 1, fields: { eventName: "Invented Festival" } },
        { op: "create", type: "Set", ref: "s", fields: { showId: mine.id, setTypeId, position: 1 } },
      ],
    });
    await previewChanges(agentId, { evidence: own, edits: [{ op: "update", type: "Show", id: other.id, rev: 1, fields: { eventName: "Elsewhere" } }] });
    await previewAdminChanges({ evidence: own, edits: [{ op: "update", type: "Show", id: mine.id, rev: 1, fields: { eventName: "Mine" } }] }, async () => ({ ...admin, email: "admin4@example.test", name: null, via: "session" as const }));

    const before = await rowCounts();
    const found = await openProposalsForShow(mine.id);
    expect(found.map((p) => p.id)).toEqual([edit.changesetId]);
    expect(found[0].readout?.counts).toBe("Added 1 set to 1 show; changed 1 show.");
    expect(found[0].records.map((r) => [r.op, r.type, r.op === "create" ? r.parent.showId : r.id])).toEqual([
      ["update", "Show", mine.id],
      ["create", "Set", mine.id],
    ]);
    expect(await rowCounts()).toEqual(before);

    // A proposal whose show changed since cannot be rebuilt: it is still found, with the reason.
    await db.show.update({ where: { id: mine.id }, data: { eventName: "Changed by hand", rev: { increment: 1 } } });
    const stale = await openProposalsForShow(mine.id);
    expect(stale.map((p) => p.id)).toEqual([edit.changesetId]);
    expect(stale[0].readout).toBeNull();
    expect(stale[0].warnings.join(" ")).toContain(`Show ${mine.id} changed since you read it`);
  });

  it("rebuilds only the previews that name the show, even with 20 older ones elsewhere (HSA-232)", async () => {
    for (const year of [1982, 1983]) {
      const made = await previewChanges(agentId, { evidence: own, edits: [createShow(year)] });
      await applyChanges(agentId, made.token as string);
    }
    const [mine, other] = await db.show.findMany({ orderBy: { dateYear: "asc" }, select: { id: true } });
    for (let n = 0; n < 21; n++) {
      const id = (await addUser({ email: `elsewhere${n}@example.test`, role: "AGENT" })).id;
      await previewChanges(id, { evidence: own, edits: [{ op: "update", type: "Show", id: other.id, rev: 1, fields: { eventName: `Elsewhere ${n}` } }] });
    }
    const spy = vi.spyOn(db, "$transaction");
    try {
      expect(await openProposalsForShow(mine.id)).toEqual([]);
      expect(spy).not.toHaveBeenCalled();

      const edit = await previewChanges(agentId, { evidence: own, edits: [{ op: "update", type: "Show", id: mine.id, rev: 1, fields: { eventName: "Invented Fair" } }] });
      spy.mockClear();
      expect((await openProposalsForShow(mine.id)).map((p) => p.id)).toEqual([edit.changesetId]);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("names a show only for an agent's plan that touches it (HSA-232)", async () => {
    for (const year of [1984, 1985]) {
      const made = await previewChanges(agentId, { evidence: own, edits: [createShow(year)] });
      await applyChanges(agentId, made.token as string);
    }
    const [mine, other] = await db.show.findMany({ orderBy: { dateYear: "asc" }, select: { id: true } });
    const edit = await previewChanges(agentId, { evidence: own, edits: [{ op: "update", type: "Show", id: mine.id, rev: 1, fields: { eventName: "Invented Gala" } }] });
    const id = edit.changesetId as number;
    expect(await proposalNamesShow(id, mine.id)).toBe(true);
    expect(await proposalNamesShow(id, other.id)).toBe(false);
    const admin = await previewAdminChanges({ evidence: own, edits: [{ op: "update", type: "Show", id: mine.id, rev: 1, fields: { eventName: "Mine" } }] }, async () => ({ id: (await addUser({ email: "admin5@example.test", role: "ADMIN" })).id, email: "admin5@example.test", name: null, role: "ADMIN" as const, via: "session" as const }));
    expect(await proposalNamesShow((admin as { changesetId: number }).changesetId, mine.id)).toBe(false);

    // The editor's Apply and Discard refuse a proposal of another show, and a changeset of another path.
    await expect(requireProposalOnShow(id, mine.id)).resolves.toBeUndefined();
    await expect(requireProposalOnShow(id, other.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(requireProposalOnShow((admin as { changesetId: number }).changesetId, mine.id)).rejects.toMatchObject({ code: "not_found" });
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
