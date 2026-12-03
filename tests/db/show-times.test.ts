import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPrisma } from "@/lib/db";
import { previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { addShow } from "../support/show-builder";

// Save rule 5 (item 95 as amended): two shows on one date with the same time, or with no time,
// each need an order on the date, and the orders differ. Invented data only.

const db = getPrisma();
let agentId: string;
let showTypeId: number;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ agentId } = await seedAgentSource(db));
  showTypeId = (await db.showType.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the order on a date (save rule 5)", () => {
  it("refuses a save that leaves two shows on one date and time without distinct orders, and takes one that orders both", async () => {
    const first = await addShow({ slug: "1980-02-28-first", year: 1980, month: 2, day: 28 });
    const second = { op: "create", type: "Show", fields: { showTypeId, dateYear: 1980, dateMonth: 2, dateDay: 28 } } as const;
    await expect(previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [second] })).rejects.toMatchObject({
      code: "invalid_input",
      message: expect.stringContaining(`on 1980-02-28 have no time`),
    });
    const sameOrder = { ...second, fields: { ...second.fields, orderOnDate: 1 } };
    const setFirst = { op: "update", type: "Show", id: first, rev: 1, fields: { orderOnDate: 1 } } as const;
    await expect(previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [setFirst, sameOrder] })).rejects.toMatchObject({ code: "invalid_input" });
    const ordered = { ...second, fields: { ...second.fields, orderOnDate: 2 } };
    const preview = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [setFirst, ordered] });
    expect(preview.token).toMatch(/^suprev_/);
    // A show on another date needs no order.
    const other = { ...second, fields: { ...second.fields, dateDay: 29 } };
    expect((await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [other] })).token).toMatch(/^suprev_/);
  });
});
