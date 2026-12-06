import { afterAll, beforeEach, expect } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { applyChanges } from "@/lib/data/changes/apply";
import { previewChanges } from "@/lib/data/changes/preview";
import { previewUndo } from "@/lib/data/changes/undo";
import { buildActionEdits, type CompoundAction } from "@/lib/data/compound/actions";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { resetDatabase } from "./reset-database";
import { seedAgentSource } from "./seed-basics";

/**
 * The database tests of the MCP `preview_action` lyric actions (HSA-375, HSA-374): a fresh
 * database with the lists and an agent before each test, and the agent's apply and undo of one
 * action. Invented data only.
 */

const own = { ownKnowledge: true };

/** Reset the database before each test and seed the lists, the agent and its source. Read them through the getters. */
export function freshAgentDatabase() {
  const db = getPrisma();
  let agent: CurrentUser;
  let sourceId: number;
  beforeEach(async () => {
    await resetDatabase(db);
    await seedLists(db);
    const seeded = await seedAgentSource(db);
    sourceId = seeded.sourceId;
    agent = { id: seeded.agentId, email: "agent@example.test", name: null, role: "AGENT", via: "token" };
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  return { db, agent: () => agent, sourceId: () => sourceId };
}

/** Preview one action as the agent, and apply it. Returns the changeset. */
export async function agentApplies(agent: CurrentUser, action: CompoundAction): Promise<number> {
  const preview = await previewChanges(agent, { evidence: own, edits: await buildActionEdits(action), counted: 1 });
  expect(preview.warnings).toEqual([]);
  const result = await applyChanges(agent, preview.token!);
  if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
  return result.changesetId;
}

/** Undo a changeset as the agent. */
export async function agentUndoes(agent: CurrentUser, changesetId: number): Promise<void> {
  const preview = await previewUndo(agent, changesetId);
  expect(preview.warnings).toEqual([]);
  const result = await applyChanges(agent, preview.token!);
  if (!result.ok) throw new Error(`not undone: ${JSON.stringify(result)}`);
}
