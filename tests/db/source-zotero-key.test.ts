import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";

// Item 184: an agent sets a source's Zotero key through a preview. Invented data only.

const db = getPrisma();
const evidence = { ownKnowledge: true };
let agentId: string;
let sourceId: number;

/** The preview refuses the edits with `invalid_input`; `words` is in the message or in a field's problem. */
async function refuses(edits: Array<Record<string, unknown>>, words: string): Promise<void> {
  const err = (await previewChanges(agentId, { evidence, edits }).then(
    () => null,
    (e: unknown) => e,
  )) as { code?: string; message?: string; fields?: Record<string, string[]> } | null;
  expect(err?.code).toBe("invalid_input");
  expect(`${err?.message} ${JSON.stringify(err?.fields ?? {})}`).toContain(words);
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId, sourceId } = await seedAgentSource(db));
});
afterAll(async () => {
  await db.$disconnect();
});

describe("a source's Zotero key through a preview", () => {
  it("creates a source with a key, and updates a key", async () => {
    const created = await previewChanges(agentId, { evidence, edits: [{ op: "create", type: "Source", fields: { key: "new-list", title: "New list", zoteroKey: "ABCD2345" } }] });
    expect((await applyChanges(agentId, created.token as string)).ok).toBe(true);
    const source = await db.source.findUniqueOrThrow({ where: { key: "new-list" } });
    expect(source.zoteroKey).toBe("ABCD2345");
    const changed = await previewChanges(agentId, { evidence, edits: [{ op: "update", type: "Source", id: source.id, rev: source.rev, fields: { zoteroKey: "WXYZ6789" } }] });
    expect((await applyChanges(agentId, changed.token as string)).ok).toBe(true);
    expect((await db.source.findUniqueOrThrow({ where: { id: source.id } })).zoteroKey).toBe("WXYZ6789");
  });

  it("refuses a key that another source holds, and names that source", async () => {
    await db.source.update({ where: { id: sourceId }, data: { zoteroKey: "HELD2345" } });
    await refuses([{ op: "create", type: "Source", fields: { key: "other", title: "Other", zoteroKey: "HELD2345" } }], `Source ${sourceId}`);
    const own = await db.entity.create({ data: { kind: "SOURCE" } });
    const row = await db.source.create({ data: { id: own.id, key: "own", title: "Own" } });
    await refuses([{ op: "update", type: "Source", id: row.id, rev: row.rev, fields: { zoteroKey: "HELD2345" } }], "already holds the Zotero key");
  });

  it("refuses a malformed key", async () => {
    for (const bad of ["SHORT", "ABCD234O", "abcd2345", "ABCD23456"]) {
      await refuses([{ op: "create", type: "Source", fields: { key: "bad", title: "Bad", zoteroKey: bad } }], "Zotero key");
    }
  });

  it("still refuses zoteroData and syncedAt", async () => {
    await refuses([{ op: "create", type: "Source", fields: { key: "x", title: "X", zoteroData: {} } }], "Source.zoteroData");
    await refuses([{ op: "create", type: "Source", fields: { key: "x", title: "X", syncedAt: "2026-01-01T00:00:00Z" } }], "Source.syncedAt");
  });
});
