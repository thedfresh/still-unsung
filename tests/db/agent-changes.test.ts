import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { listChangesets } from "@/lib/data/changes/list";
import { getRecord } from "@/lib/data/records";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { SOURCE_TEXT_MAX } from "@/lib/validation/source-text";
import { formatPreview } from "@/lib/changes/preview-format";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";

const db = getPrisma();
let agentId: string;
let sourceId: number;
let setTypeId: number;
let showTypeId: number;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId, sourceId } = await seedAgentSource(db));
  setTypeId = (await db.setType.findFirstOrThrow()).id;
  showTypeId = (await db.showType.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

const evidence = () => ({ sourceId, place: "page 4" });

async function makeShow() {
  const preview = await previewChanges(agentId, {
    evidence: evidence(),
    edits: [{ op: "create", type: "Show", fields: { showTypeId, dateYear: 1978, dateMonth: 5, dateDay: 23 } }],
  });
  await applyChanges(agentId, preview.token as string);
  return db.show.findFirstOrThrow();
}

describe("preview and apply", () => {
  it("previews a change without writing it, then applies it with a changeset", async () => {
    const show = await makeShow();
    const preview = await previewChanges(agentId, {
      evidence: evidence(),
      edits: [{ op: "update", type: "Show", id: show.id, rev: show.rev, fields: { timeLabel: "Late" } }],
    });
    expect(preview.warnings).toEqual([]);
    expect(preview.token).toMatch(/^suprev_/);
    expect(formatPreview(preview)).toContain("time label: added “Late”");
    expect((await db.show.findUniqueOrThrow({ where: { id: show.id } })).timeLabel).toBeNull();

    const result = await applyChanges(agentId, preview.token as string);
    expect(result.ok).toBe(true);
    const after = await db.show.findUniqueOrThrow({ where: { id: show.id } });
    expect(after.timeLabel).toBe("Late");
    expect(after.rev).toBe(show.rev + 1);

    const [change] = (await listChangesets()).changes;
    expect(change).toMatchObject({ path: "MCP", status: "APPLIED", userEmail: "agent@example.test", userRole: "AGENT" });
    expect(change.evidence).toContain("Synthetic notebook");
    const item = change.items.find((i) => i.tableName === "shows");
    expect(item?.before).toMatchObject({ timeLabel: null, rev: show.rev });
    expect(item?.after).toMatchObject({ timeLabel: "Late" });
    // The evidence stays on the changeset. No citation is written from it (item 109).
    expect(await db.citation.count()).toBe(0);
    expect(formatPreview(preview)).not.toContain("Citations written");
  });

  it("works once", async () => {
    const preview = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [{ op: "create", type: "Show", fields: { showTypeId, dateYear: 1990 } }] });
    await applyChanges(agentId, preview.token as string);
    await expect(applyChanges(agentId, preview.token as string)).rejects.toMatchObject({ code: "not_found" });
    expect(await db.show.count()).toBe(1);
    expect(await db.citation.count()).toBe(0); // own knowledge writes no citation
  });

  it("refuses an expired token and another user's token", async () => {
    const other = (await addUser({ email: "agent2@example.test", role: "AGENT" })).id;
    const preview = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [{ op: "create", type: "Show", fields: { showTypeId, dateYear: 1990 } }] });
    await expect(applyChanges(other, preview.token as string)).rejects.toMatchObject({ code: "not_found" });
    await db.changeset.update({ where: { id: preview.changesetId as number }, data: { previewExpiresAt: new Date(Date.now() - 1000) } });
    await expect(applyChanges(agentId, preview.token as string)).rejects.toMatchObject({ code: "not_found" });
    expect(await db.show.count()).toBe(0);
  });
});

describe("what an agent may not do", () => {

  it("rolls back the whole apply when one edit fails", async () => {
    const show = await makeShow();
    const preview = await previewChanges(agentId, {
      evidence: evidence(),
      edits: [
        { op: "create", type: "Show", fields: { showTypeId, dateYear: 1991 } },
        { op: "create", type: "WorkKind", fields: { name: "Invented kind" } },
        { op: "update", type: "Show", id: show.id, rev: show.rev, fields: { timeLabel: "Late" } },
      ],
    });
    // A unique name gets taken before the apply. (A slug is never typed: HSA-299.)
    await db.workKind.create({ data: { name: "Invented kind" } });
    await expect(applyChanges(agentId, preview.token as string)).rejects.toMatchObject({ code: "conflict" });
    expect(await db.show.count()).toBe(1);
    expect((await db.show.findUniqueOrThrow({ where: { id: show.id } })).timeLabel).toBeNull();
  });
});

describe("read and search", () => {
  it("reads a show with its sets and segments in order", async () => {
    const preview = await previewChanges(agentId, {
      evidence: { ownKnowledge: true },
      edits: [
        { op: "create", type: "Show", ref: "show", fields: { showTypeId, dateYear: 1980 } },
        { op: "create", type: "Set", ref: "s2", fields: { showId: { ref: "show" }, position: 2, setTypeId } },
        { op: "create", type: "Set", ref: "s1", fields: { showId: { ref: "show" }, position: 1, setTypeId } },
        { op: "create", type: "Segment", fields: { setId: { ref: "s1" }, sortKey: "b" } },
        { op: "create", type: "Segment", fields: { setId: { ref: "s1" }, sortKey: "a" } },
      ],
    });
    await applyChanges(agentId, preview.token as string);
    const show = await db.show.findFirstOrThrow();
    const record = (await getRecord("Show", { id: show.id })) as { sets: Array<{ position: number; segments: Array<{ sortKey: string }> }> };
    expect(record.sets.map((x) => x.position)).toEqual([1, 2]);
    expect(record.sets[0].segments.map((x) => x.sortKey)).toEqual(["a", "b"]);
  });

  it("lists the evidence of every change to a record, newest first", async () => {
    const show = await makeShow();
    const preview = await previewChanges(agentId, {
      evidence: { ownKnowledge: true },
      edits: [{ op: "update", type: "Show", id: show.id, rev: show.rev, fields: { timeLabel: "Late" } }],
    });
    await applyChanges(agentId, preview.token as string);
    const record = await getRecord("Show", { id: show.id });
    const from = record.whereThisCameFrom as Array<{ action: string; evidence: string }>;
    expect(from.map((c) => c.action)).toEqual(["changed", "created"]);
    expect(from[0].evidence).toBe("own knowledge");
    expect(from[1].evidence).toContain("page 4");
  });
});

describe("sources without a Zotero link (item 108)", () => {

  it("refuses to change the date of a linked source, and takes a new title (item 205)", async () => {
    const linked = await db.source.findUniqueOrThrow({ where: { id: sourceId } });
    await expect(
      previewChanges(agentId, {
        evidence: evidence(),
        edits: [{ op: "update", type: "Source", id: linked.id, rev: linked.rev, fields: { dateYear: 1999 } }],
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    // The site owns the title, a linked source's too.
    const titled = await previewChanges(agentId, {
      evidence: evidence(),
      edits: [{ op: "update", type: "Source", id: linked.id, rev: linked.rev, fields: { title: "New title" } }],
    });
    expect(titled.token).toMatch(/^suprev_/);
    // Other fields of a linked source stay editable.
    const preview = await previewChanges(agentId, {
      evidence: evidence(),
      edits: [{ op: "update", type: "Source", id: linked.id, rev: linked.rev, fields: { otherNames: ["notebook"] } }],
    });
    expect(preview.token).toMatch(/^suprev_/);
  });

  it("lets an agent propose the extracted text of a linked source, and refuses a text that is too long (item 150)", async () => {
    const linked = await db.source.findUniqueOrThrow({ where: { id: sourceId } });
    const set = (extractedText: string) => ({ evidence: evidence(), edits: [{ op: "update" as const, type: "Source", id: linked.id, rev: linked.rev, fields: { extractedText } }] });
    const preview = await previewChanges(agentId, set("Invented OCR text of the notebook."));
    expect(preview.token).toMatch(/^suprev_/);
    expect((await db.source.findUniqueOrThrow({ where: { id: sourceId } })).extractedText).toBeNull();
    await applyChanges(agentId, preview.token as string);
    expect((await db.source.findUniqueOrThrow({ where: { id: sourceId } })).extractedText).toBe("Invented OCR text of the notebook.");
    await expect(previewChanges(agentId, set("x".repeat(SOURCE_TEXT_MAX + 1)))).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("delete edits (HSA-167)", () => {
  const own = { ownKnowledge: true };

  /** A show with one set, two talk segments and a reference from the first one to the source. */
  async function makeSegments() {
    const partOf = await db.referenceKind.findUniqueOrThrow({ where: { name: "part of" } });
    const preview = await previewChanges(agentId, {
      evidence: evidence(),
      edits: [
        { op: "create", type: "Show", ref: "show", fields: { showTypeId, dateYear: 1980, dateMonth: 11, dateDay: 14 } },
        { op: "create", type: "Set", ref: "set", fields: { showId: { ref: "show" }, position: 1, setTypeId } },
        { op: "create", type: "Segment", ref: "a", fields: { setId: { ref: "set" }, sortKey: "a", delivery: "SPOKEN", summary: "First talk." } },
        { op: "create", type: "Segment", ref: "b", fields: { setId: { ref: "set" }, sortKey: "b", delivery: "SPOKEN", summary: "Second talk." } },
        { op: "create", type: "Reference", fields: { fromId: { ref: "a" }, toId: sourceId, referenceKindId: partOf.id } },
      ],
    });
    await applyChanges(agentId, preview.token as string);
    const [a, b] = await db.segment.findMany({ orderBy: { sortKey: "asc" } });
    return { a, b, reference: await db.reference.findFirstOrThrow() };
  }

  async function addCitation(entityId: number) {
    const preview = await previewChanges(agentId, {
      evidence: evidence(),
      edits: [{ op: "create", type: "Citation", fields: { entityId, sourceId, place: "page 1" } }],
    });
    await applyChanges(agentId, preview.token as string);
    return db.citation.findFirstOrThrow({ where: { entityId }, orderBy: { id: "desc" } });
  }

  it("removes the entity row of a deleted record in the same transaction", async () => {
    const { a, b, reference } = await makeSegments();
    const preview = await previewChanges(agentId, {
      evidence: own,
      edits: [
        { op: "delete", type: "Reference", id: reference.id, rev: reference.rev },
        { op: "delete", type: "Segment", id: b.id, rev: b.rev },
      ],
    });
    await applyChanges(agentId, preview.token as string);
    expect(await db.segment.findUnique({ where: { id: b.id } })).toBeNull();
    expect(await db.entity.findUnique({ where: { id: b.id } })).toBeNull();
    expect(await db.entity.findUnique({ where: { id: reference.id } })).toBeNull();
    expect(await db.segment.findUnique({ where: { id: a.id } })).not.toBeNull();
  });

  it("refuses to delete a segment that still has a reference, and names the reference", async () => {
    const { a, reference } = await makeSegments();
    const error = await previewChanges(agentId, { evidence: own, edits: [{ op: "delete", type: "Segment", id: a.id, rev: a.rev }] }).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "invalid_input" });
    expect((error as Error).message).toContain(`1 reference attached (Reference ${reference.id})`);
    expect(await db.segment.count()).toBe(2);
  });

  it("reads a delete on the Changes page", async () => {
    const show = await makeShow();
    const citation = await addCitation(show.id);
    const preview = await previewChanges(agentId, { evidence: own, edits: [{ op: "delete", type: "Citation", id: citation.id, rev: citation.rev }] });
    await applyChanges(agentId, preview.token as string);
    const { changes } = await listChangesets(1);
    expect(changes[0].counts).toBe("Deleted 1 citation.");
    expect(changes[0].readout).toContain("Deleted · Citation");
  });
});
