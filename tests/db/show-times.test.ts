import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { orderedShowIds } from "@/lib/data/order/show-order";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges, previewUndo } from "../support/agent-writes";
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

describe("the default time of a label", () => {
  const DATE = { dateYear: 1982, dateMonth: 10, dateDay: 14 };
  const at = (hour: number) => new Date(hour * 3_600_000);
  const save = async (edit: Record<string, unknown>) => {
    const { token } = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [edit] } as never);
    const applied = await applyChanges(agentId, token ?? "");
    if (!applied.ok) throw new Error("the save was refused");
    return applied;
  };
  const create = async (fields: Record<string, unknown>) => {
    await save({ op: "create", type: "Show", fields: { showTypeId, ...DATE, ...fields } });
    return db.show.findFirstOrThrow({ orderBy: { id: "desc" } });
  };
  const update = async (id: number, fields: Record<string, unknown>) => {
    const { rev } = await db.show.findUniqueOrThrow({ where: { id } });
    const applied = await save({ op: "update", type: "Show", id, rev, fields });
    return { show: await db.show.findUniqueOrThrow({ where: { id } }), applied };
  };

  it("gives a new Early show 20:00, marked possible, so it goes before a Late show with a sourced time", async () => {
    const late = await create({ timeLabel: "Late", scheduledTime: "21:00" });
    const early = await create({ timeLabel: "Early" });
    expect(early).toMatchObject({ scheduledTime: at(20), scheduledTimeCertainty: "POSSIBLE" });
    expect(late).toMatchObject({ scheduledTime: at(21), scheduledTimeCertainty: "CONFIRMED" });
    expect(await orderedShowIds(db)).toEqual([early.id, late.id]);
  });

  it("moves a default with its label, clears it with the label, and leaves a sourced time alone", async () => {
    const show = await create({ timeLabel: "Early" });
    expect((await update(show.id, { timeLabel: "Late" })).show).toMatchObject({ scheduledTime: at(22), scheduledTimeCertainty: "POSSIBLE" });
    expect((await update(show.id, { timeLabel: null })).show).toMatchObject({ scheduledTime: null, scheduledTimeCertainty: "CONFIRMED" });
    await update(show.id, { timeLabel: "Early", scheduledTime: "19:30", scheduledTimeCertainty: "CONFIRMED" });
    expect((await update(show.id, { timeLabel: "Late" })).show).toMatchObject({ scheduledTime: at(19.5), scheduledTimeCertainty: "CONFIRMED" });
  });

  it("gives no time for Midnight, for other words, or in a save that does not touch the label or the time", async () => {
    expect((await create({ timeLabel: "Midnight" })).scheduledTime).toBeNull();
    expect((await create({ dateDay: 15, timeLabel: "Matinee" })).scheduledTime).toBeNull();
    const old = await addShow({ slug: "1982-10-16-early", year: 1982, month: 10, day: 16, timeLabel: "Early" });
    expect((await update(old, { billedAs: "An Invented Bill" })).show.scheduledTime).toBeNull();
  });

  it("is taken back by an undo", async () => {
    const id = await addShow({ slug: "1982-10-17", year: 1982, month: 10, day: 17 });
    const { applied } = await update(id, { timeLabel: "Early" });
    const { token } = await previewUndo(agentId, applied.changesetId);
    await applyChanges(agentId, token ?? "");
    expect(await db.show.findUniqueOrThrow({ where: { id } })).toMatchObject({ timeLabel: null, scheduledTime: null, scheduledTimeCertainty: "CONFIRMED" });
  });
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
