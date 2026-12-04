import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { changeLineText } from "@/lib/changes/line-text";
import { pendingChanges, recentChanges } from "@/lib/data/changes/recent";
import { findRecord } from "@/lib/data/records";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges, previewUndo } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { entity, songWorkKind } from "../support/show-builder";

// The MCP tools `find_work`, `find_source` and `list_changes` (architecture 3.5), on their data
// functions: the tool adds no rule of its own. Invented data only.

const db = getPrisma();
let agentId: string;

async function work(title: string, extra: { otherNames?: string[]; matchSpellings?: string[] } = {}) {
  return (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: await songWorkKind(), ...extra } })).id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId } = await seedAgentSource(db));
});
afterAll(async () => {
  await db.$disconnect();
});

describe("find_work and find_source", () => {
  it("find_work reports one, several or none, by title, other name and match spelling", async () => {
    const id = await work("Invented Tune", { otherNames: ["The Invented Reel"], matchSpellings: ["Invnted Tune"] });
    await work("Invented Tune Two");
    expect(await findRecord("Work", "reel")).toMatchObject({ found: "one", hits: [{ id, matchedBy: ["other name: The Invented Reel"] }] });
    expect(await findRecord("Work", "Invnted")).toMatchObject({ found: "one", hits: [{ id }] });
    expect(await findRecord("Work", "invented tune")).toMatchObject({ found: "several", note: expect.stringContaining("Stop and ask") });
    expect(await findRecord("Work", "nothing like it")).toMatchObject({ found: "none", hits: [] });
  });

  it("find_source finds a source by title, other name, key and Zotero key, and a key matches whole", async () => {
    const source = await entity("SOURCE");
    await db.source.create({ data: { id: source, key: "sample-list", zoteroKey: "ZK-FIND", otherNames: ["Sample Listing"], title: "Invented tape list", zoteroData: {}, syncedAt: new Date() } });
    for (const text of ["tape lis", "sample listing", "SAMPLE-LIST", "zk-find"]) expect(await findRecord("Source", text)).toMatchObject({ found: "one", hits: [{ id: source }] });
    expect((await findRecord("Source", "sample-l")).hits.map((hit) => hit.matchedBy).flat()).not.toContain("key");
  });
});

describe("list_changes", () => {
  const edit = { op: "create", type: "Period", fields: { name: "Invented years" } };

  it("lists applied changes newest first, marks an undone one and the undo, and lists open previews apart", async () => {
    const first = await applyChanges(agentId, (await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [edit] })).token as string);
    if (!first.ok) throw new Error("not applied");
    const undo = await applyChanges(agentId, (await previewUndo(agentId, first.changesetId)).token as string);
    if (!undo.ok) throw new Error("undo not applied");
    const open = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [{ ...edit, fields: { name: "Other years" } }] });

    const applied = await recentChanges();
    expect(applied.map((line) => [line.id, line.state, line.undoes])).toEqual([
      [undo.changesetId, "applied", first.changesetId],
      [first.changesetId, "undone", null],
    ]);
    expect(changeLineText(applied[0])).toContain(`It undid change ${first.changesetId}.`);
    expect(changeLineText(applied[1])).toMatch(/^Change \d+ \(undone, .* UTC, by agent@example.test\): .* Evidence: own knowledge\.$/);
    expect(applied.map((line) => line.id)).not.toContain(open.changesetId);

    const pending = await pendingChanges();
    expect(pending.map((line) => [line.id, line.state])).toEqual([[open.changesetId, "pending"]]);
    expect(await recentChanges(1)).toHaveLength(1);
  });
});
