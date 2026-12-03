import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { previewChanges } from "../support/agent-writes";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";

const db = getPrisma();
let agentId: string;
let sourceId: number;
let workKindId: number;


beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId, sourceId } = await seedAgentSource(db));
  workKindId = (await db.workKind.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("work names (item 142)", () => {

  async function tryPreview(edits: unknown[]) {
    return previewChanges(agentId, { evidence: { sourceId, place: "page 1" }, edits });
  }

  it("rejects a create with a shown name that is not an other name", async () => {
    await expect(
      tryPreview([{ op: "create", type: "Work", fields: { title: "Juliet Song", workKindId, otherNames: ["Juliet Alt"], shownOtherNames: ["Juliet Missing"] } }]),
    ).rejects.toThrow("Shown other names must also be other names: Juliet Missing.");
  });
});

