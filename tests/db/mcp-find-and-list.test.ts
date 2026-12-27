import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { changeLineText } from "@/lib/changes/line-text";
import { listChangesets } from "@/lib/data/changes/list";
import { changeDetails, changeLinePage, MAX_DETAIL_CHANGES, pendingChanges, recentChanges } from "@/lib/data/changes/recent";
import { utcDayRange } from "@/lib/dates/utc-day";
import { findRecord } from "@/lib/data/records";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges, previewUndo } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { entity, songWorkKind } from "../support/show-builder";

// The MCP tools `find_work`, `find_source` and `list_changes`, on their data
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
    expect(changeLineText(applied[1])).toMatch(/^Change \d+ \(undone, .* UTC, by agent@example.test\): .* Evidence: own knowledge\. Listed in recent changes: (yes|no)\.$/);
    expect(applied.map((line) => line.id)).not.toContain(open.changesetId);

    const pending = await pendingChanges();
    expect(pending.map((line) => [line.id, line.state])).toEqual([[open.changesetId, "pending"]]);
    expect(await recentChanges(1)).toHaveLength(1);
  });

  /** Apply one change and set the moment it was applied. */
  async function appliedAt(name: string, at: string): Promise<number> {
    const done = await applyChanges(agentId, (await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [{ ...edit, fields: { name } }] })).token as string);
    if (!done.ok) throw new Error("not applied");
    await db.changeset.update({ where: { id: done.changesetId }, data: { appliedAt: new Date(at) } });
    return done.changesetId;
  }

  it("keeps the changes applied in a range of UTC days, both ends included, and pages them", async () => {
    await appliedAt("Years A", "2026-12-20T23:59:59.999Z");
    const first = await appliedAt("Years B", "2026-12-21T00:00:00.000Z");
    const middle = await appliedAt("Years C", "2026-12-22T12:00:00.000Z");
    const last = await appliedAt("Years D", "2026-12-22T23:59:59.999Z");
    await appliedAt("Years E", "2026-12-23T00:00:00.000Z");
    const range = utcDayRange("2026-12-21", "2026-12-22");

    const whole = await changeLinePage({ range });
    expect(whole.lines.map((line) => line.id)).toEqual([last, middle, first]);
    expect(whole).toMatchObject({ total: 3, page: 1, pages: 1 });

    const pageOne = await changeLinePage({ range, limit: 2 });
    expect(pageOne.lines.map((line) => line.id)).toEqual([last, middle]);
    expect(pageOne).toMatchObject({ total: 3, page: 1, pages: 2 });
    const pageTwo = await changeLinePage({ range, limit: 2, page: 2 });
    expect(pageTwo.lines.map((line) => line.id)).toEqual([first]);
    // A page past the end gives the last page.
    expect(await changeLinePage({ range, limit: 2, page: 9 })).toMatchObject({ page: 2 });

    expect((await changeLinePage({ range: utcDayRange("2026-12-23") })).lines).toHaveLength(1);
    expect((await changeLinePage({ range: utcDayRange(undefined, "2026-12-20") })).lines).toHaveLength(1);
    expect((await changeLinePage()).total).toBe(5);
  });

  it("gives the detail of a change by ID: its line, then the readout of the Changes page", async () => {
    const applied = await applyChanges(agentId, (await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [edit] })).token as string);
    if (!applied.ok) throw new Error("not applied");
    const open = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [{ ...edit, fields: { name: "Other years" } }] });

    const [detail, pending, unknown] = await changeDetails([applied.changesetId, open.changesetId as number, 999_999]);
    const [line] = await recentChanges();
    const row = (await listChangesets()).changes.find((change) => change.id === applied.changesetId)!;
    expect(detail).toBe(`${changeLineText(line)}\n${row.readout}`);
    expect(detail).toContain("Invented years");
    // A preview that was not applied and an unknown ID have no detail.
    expect(pending).toBe(`Change ${open.changesetId} is a preview that was not applied. It has no detail here.`);
    expect(pending).not.toContain("Other years");
    expect(unknown).toBe("No change 999999.");
  });

  it("gives an undone change its detail, and no more changes than the limit", async () => {
    const first = await applyChanges(agentId, (await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [edit] })).token as string);
    if (!first.ok) throw new Error("not applied");
    const undo = await applyChanges(agentId, (await previewUndo(agentId, first.changesetId)).token as string);
    if (!undo.ok) throw new Error("undo not applied");
    const [undone] = await changeDetails([first.changesetId]);
    expect(undone).toMatch(/^Change \d+ \(undone, /);
    expect(undone).toContain("Invented years");
    const many = Array.from({ length: MAX_DETAIL_CHANGES + 3 }, (_, index) => 900_000 + index);
    expect(await changeDetails(many)).toHaveLength(MAX_DETAIL_CHANGES);
    // An ID asked twice is answered once.
    expect(await changeDetails([first.changesetId, first.changesetId])).toHaveLength(1);
  });
});
