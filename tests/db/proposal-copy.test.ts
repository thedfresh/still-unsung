import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { discardPreview } from "@/lib/data/changes/apply";
import { loadDraft } from "@/lib/data/drafts";
import { getPendingPreview, keepCopiedProposal, proposalOutcome } from "@/lib/data/changes/pending";
import { getPrisma } from "@/lib/db";
import { choiceOfEvidence, evidenceOf, evidenceWords } from "@/lib/evidence-choice";
import { recordDraftKey } from "@/lib/validation/drafts";
import { draftOfData, editsOf } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { copyProposal, settleConflict } from "@/lib/shows/draft-proposal";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-395: an agent's proposal, made through the MCP preview path, copied into the admin's show
// draft and saved as the admin's own change. Invented data only.

const db = getPrisma();
let admin: CurrentUser;
let agentId: string;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const actors = await seedActors();
  admin = actors.admin;
  agentId = actors.agent.id;
});
afterAll(async () => {
  await db.$disconnect();
});

const work = async (title: string) => (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: await songWorkKind() } })).id;

/** A show with one set of two songs, and the agent's proposal: an event name, a new song after the first, the second song deleted. */
async function seed(evidence: Record<string, unknown> = { ownKnowledge: true }) {
  const showId = await addShow({ slug: "show-copy", year: 1981, month: 3, day: 14 });
  const setId = await addSet(showId, (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id);
  const first = await addSegment(setId, "a", { workId: await work("Lark") });
  const second = await addSegment(setId, "b", { workId: await work("Plover") });
  const added = await work("Swift");
  const rev = async (id: number) => (await db.segment.findUniqueOrThrow({ where: { id } })).rev;
  const made = await previewChanges(agentId, {
    evidence,
    edits: [
      { op: "update", type: "Show", id: showId, rev: (await db.show.findUniqueOrThrow({ where: { id: showId } })).rev, fields: { eventName: "Invented Fest" } },
      { op: "create", type: "Segment", fields: { setId, sortKey: "am", workId: added } },
      { op: "delete", type: "Segment", id: second, rev: await rev(second) },
    ],
  });
  return { showId, setId, first, second, added, changesetId: made.changesetId as number };
}

const counts = async () => [await db.segment.count(), await db.changeset.count(), await db.changesetItem.count()];
const titles = async (setId: number) =>
  (await db.segment.findMany({ where: { setId }, orderBy: { sortKey: "asc" }, select: { work: { select: { title: true } } } })).map((s) => s.work?.title);

describe("copy an agent's proposal into the show draft (HSA-395)", () => {
  it("reads the show before and after the proposal without writing, and one admin save writes the copy", async () => {
    const s = await seed();
    const was = await counts();
    const outcome = await proposalOutcome(s.changesetId, s.showId);
    if (!outcome.ok) throw new Error(outcome.reasons.join(" "));
    expect(await counts()).toEqual(was);
    expect(outcome.before.sets[0].segments.map((g) => g.workTitle)).toEqual(["Lark", "Plover"]);
    expect(outcome.after.sets[0].segments.map((g) => g.workTitle)).toEqual(["Lark", "Swift"]);
    expect(outcome.records.map((r) => [r.op, r.type])).toEqual(expect.arrayContaining([["update", "Show"], ["create", "Segment"], ["delete", "Segment"]]));
    expect(choiceOfEvidence(outcome.evidence)).toEqual({ kind: "own" });

    const base = draftOfData(outcome.before);
    const result = copyProposal(base, base, outcome.before, outcome.after, outcome.records, outcome.written);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    await discardPreview(admin, s.changesetId);
    expect((await getPendingPreview(s.changesetId))?.state).toBe("discarded");

    const changes = buildChanges(base, result.work, outcome.before.setTypes);
    const picked = evidenceOf(choiceOfEvidence(outcome.evidence));
    if ("error" in picked) throw new Error(picked.error);
    const saved = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: picked.evidence }, async () => admin);
    expect(saved.status).toBe("saved");
    expect(await titles(s.setId)).toEqual(["Lark", "Swift"]);
    expect((await db.show.findUniqueOrThrow({ where: { id: s.showId } })).eventName).toBe("Invented Fest");
    // One changeset of the admin's holds the copy; the agent's proposal saved nothing.
    const applied = await db.changeset.findMany({ where: { status: "APPLIED" }, select: { userId: true, ownKnowledge: true } });
    expect(applied).toEqual([{ userId: admin.id, ownKnowledge: true }]);
  });

  it("keeps the admin's own value as a conflict; taking the agent's saves the agent's", async () => {
    const s = await seed();
    const outcome = await proposalOutcome(s.changesetId, s.showId);
    if (!outcome.ok) throw new Error(outcome.reasons.join(" "));
    const base = draftOfData(outcome.before);
    const mine = { ...base, show: { ...base.show, fields: { ...base.show.fields, eventName: "My own name" } } };
    const result = copyProposal(base, mine, outcome.before, outcome.after, outcome.records, outcome.written);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    expect(result.work.conflicts?.map((c) => c.key)).toEqual(["show"]);
    const settled = settleConflict(result.work, "show", "theirs");
    const changes = buildChanges(base, settled, outcome.before.setTypes);
    const saved = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: { ownKnowledge: true } }, async () => admin);
    expect(saved.status).toBe("saved");
    expect((await db.show.findUniqueOrThrow({ where: { id: s.showId } })).eventName).toBe("Invented Fest");
    expect(await titles(s.setId)).toEqual(["Lark", "Swift"]);
  });

  it("refuses a proposal that can no longer be applied, with the reason", async () => {
    const s = await seed();
    await db.show.update({ where: { id: s.showId }, data: { eventName: "Changed by hand", rev: { increment: 1 } } });
    const outcome = await proposalOutcome(s.changesetId, s.showId);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reasons.join(" ")).toContain(`Show ${s.showId} changed since you read it`);
  });

  it("refuses a proposal that is not open any more", async () => {
    const s = await seed();
    await discardPreview(admin, s.changesetId);
    expect(await proposalOutcome(s.changesetId, s.showId)).toEqual({ ok: false, reasons: ["This proposal is no longer open."] });
  });

  it("carries evidence other than own knowledge into the draft and the admin's save", async () => {
    const source = await db.source.create({ data: { id: await entity("SOURCE"), key: "invented-notebook", title: "Invented notebook" } });
    const s = await seed({ sourceId: source.id, place: "p. 7" });
    const outcome = await proposalOutcome(s.changesetId, s.showId);
    if (!outcome.ok) throw new Error(outcome.reasons.join(" "));
    expect(outcome.evidence).toMatchObject({ ownKnowledge: false, sourceId: source.id, place: "p. 7" });
    const choice = choiceOfEvidence(outcome.evidence);
    expect(choice).toEqual({ kind: "other", type: "source", id: String(source.id), place: "p. 7" });
    expect(evidenceWords(choice)).toBe(`source ${source.id} (p. 7)`);

    const base = draftOfData(outcome.before);
    const result = copyProposal(base, base, outcome.before, outcome.after, outcome.records, outcome.written);
    if (!result.ok) throw new Error(result.reasons.join(" "));
    const changes = buildChanges(base, result.work, outcome.before.setTypes);
    const picked = evidenceOf(choice);
    if ("error" in picked) throw new Error(picked.error);
    const saved = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: picked.evidence }, async () => admin);
    expect(saved.status).toBe("saved");
    const applied = await db.changeset.findMany({ where: { status: "APPLIED" }, select: { userId: true, ownKnowledge: true, sourceId: true, place: true } });
    expect(applied).toEqual([{ userId: admin.id, ownKnowledge: false, sourceId: source.id, place: "p. 7" }]);
  });

  describe("keeping the copy and discarding the proposal together", () => {
    const bodyOf = async (s: Awaited<ReturnType<typeof seed>>) => {
      const outcome = await proposalOutcome(s.changesetId, s.showId);
      if (!outcome.ok) throw new Error(outcome.reasons.join(" "));
      const base = draftOfData(outcome.before);
      const result = copyProposal(base, base, outcome.before, outcome.after, outcome.records, outcome.written);
      if (!result.ok) throw new Error(result.reasons.join(" "));
      return { v: 1, base, work: result.work, choice: choiceOfEvidence(outcome.evidence) };
    };
    const ref = (showId: number) => ({ kind: "show" as const, key: recordDraftKey(showId) });

    it("keeps the draft and discards the proposal in one step", async () => {
      const s = await seed();
      const body = await bodyOf(s);
      await keepCopiedProposal(admin, s.changesetId, s.showId, body);
      expect(await loadDraft(admin, ref(s.showId))).toEqual(JSON.parse(JSON.stringify(body)));
      expect((await getPendingPreview(s.changesetId))?.state).toBe("discarded");
    });

    it("discards nothing when the draft cannot be kept", async () => {
      const s = await seed();
      const body = { ...(await bodyOf(s)), padding: "x".repeat(2_000_001) };
      await expect(keepCopiedProposal(admin, s.changesetId, s.showId, body)).rejects.toThrow();
      expect(await loadDraft(admin, ref(s.showId))).toBeNull();
      expect((await getPendingPreview(s.changesetId))?.state).toBe("open");
    });

    it("keeps no draft when the proposal was discarded meanwhile", async () => {
      const s = await seed();
      const body = await bodyOf(s);
      await discardPreview(admin, s.changesetId);
      await expect(keepCopiedProposal(admin, s.changesetId, s.showId, body)).rejects.toThrow();
      expect(await loadDraft(admin, ref(s.showId))).toBeNull();
    });

    it("refuses a body that is not a draft of this show", async () => {
      const s = await seed();
      const body = await bodyOf(s);
      await expect(keepCopiedProposal(admin, s.changesetId, s.showId, { ...body, work: { ...body.work, showId: s.showId + 1 } })).rejects.toThrow();
      expect((await getPendingPreview(s.changesetId))?.state).toBe("open");
    });
  });
});
