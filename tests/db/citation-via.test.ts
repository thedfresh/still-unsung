import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { formatPreview } from "@/lib/changes/preview-format";
import { getRecord } from "@/lib/data/records";
import { readRecordPanels } from "@/lib/data/records/record-panels";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges, previewUndo } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";

// HSA-636 (data-model item 201): a citation's via source, through the MCP tools' one edit tool.
// The database holds the two rules; the tools refuse in plain words. Invented data only.

const db = getPrisma();
let agentId: string;
let book: number;
let base: number;
let list: number;
let workId: number;

async function source(key: string, title: string): Promise<number> {
  const entity = await db.entity.create({ data: { kind: "SOURCE" } });
  await db.source.create({ data: { id: entity.id, key, title } });
  return entity.id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId, sourceId: book } = await seedAgentSource(db));
  base = await source("test-base", "Test Base");
  list = await source("test-list", "Test List");
  const work = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: work.id, title: "Invented Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  workId = work.id;
});
afterAll(async () => {
  await db.$disconnect();
});

const own = { ownKnowledge: true } as const;

async function apply(edits: unknown[]) {
  const preview = await previewChanges(agentId, { evidence: own, edits: edits as never });
  const result = await applyChanges(agentId, preview.token as string);
  if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
  return { preview, changesetId: result.changesetId as number };
}

const citation = () => db.citation.findFirstOrThrow({ where: { entityId: workId } });

describe("a citation's via source (item 201)", () => {
  it("the tools set, change and clear it, the preview names it, get_record shows it, and Undo puts it back", async () => {
    const created = await apply([{ op: "create", type: "Citation", fields: { entityId: workId, sourceId: book, viaSourceId: base, place: "p. 12" } }]);
    expect(formatPreview(created.preview)).toContain("Test Base");
    expect((await citation()).viaSourceId).toBe(base);
    const record = (await getRecord("Work", { id: workId })) as { attachments: { citations: Array<{ viaSourceId: number | null }> } };
    expect(record.attachments.citations[0].viaSourceId).toBe(base);
    // The admin's citation rows name it, and the cite form opens with it.
    const { panels } = await readRecordPanels(db, new Map([[workId, "work"]]), []);
    expect(panels.work.citations[0]).toMatchObject({ viaSourceId: base, viaSourceTitle: "Test Base", label: 'source "Synthetic notebook", via source "Test Base"' });

    const before = await citation();
    const changed = await apply([{ op: "update", type: "Citation", id: before.id, rev: before.rev, fields: { viaSourceId: list } }]);
    expect(formatPreview(changed.preview)).toContain("Test List");
    expect((await citation()).viaSourceId).toBe(list);

    const now = await citation();
    const cleared = await apply([{ op: "update", type: "Citation", id: now.id, rev: now.rev, fields: { viaSourceId: null } }]);
    expect((await citation()).viaSourceId).toBeNull();

    // Undo of the clear brings the via back; undo of the change brings the first one back.
    expect((await applyChanges(agentId, (await previewUndo(agentId, cleared.changesetId)).token as string)).ok).toBe(true);
    expect((await citation()).viaSourceId).toBe(list);
    expect((await applyChanges(agentId, (await previewUndo(agentId, changed.changesetId)).token as string)).ok).toBe(true);
    expect((await citation()).viaSourceId).toBe(base);
  });

  it("refuses a via source with no source, and a via source that is the citation's own source, in plain words", async () => {
    const person = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: person.id, name: "Invented Teller", key: "invented-teller" } });
    const noSource = previewChanges(agentId, { evidence: own, edits: [{ op: "create", type: "Citation", fields: { entityId: workId, contributorId: person.id, viaSourceId: base } }] });
    await expect(noSource).rejects.toThrow(/via source needs a source on the same citation/);
    const itself = previewChanges(agentId, { evidence: own, edits: [{ op: "create", type: "Citation", fields: { entityId: workId, sourceId: book, viaSourceId: book } }] });
    await expect(itself).rejects.toThrow(/via source is never its own source/);
    expect(await db.citation.count()).toBe(0);
  });
});
