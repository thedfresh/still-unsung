import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { applyPreviewById } from "@/lib/data/changes/apply";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";

// The server setting that lets a token apply its own preview, and the removed edit cap (HSA-457).
const db = getPrisma();
let agentId: string;
let evidence: { sourceId: number };
let showTypeId: number;
let setTypeId: number;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const seeded = await seedAgentSource(db);
  agentId = seeded.agentId;
  evidence = { sourceId: seeded.sourceId };
  showTypeId = (await db.showType.findFirstOrThrow()).id;
  setTypeId = (await db.setType.findFirstOrThrow()).id;
});
afterEach(() => {
  process.env.AGENT_SELF_APPLY = "true"; // the db setup's value
});
afterAll(async () => {
  await db.$disconnect();
});

const createShow = (year: number, month = 1, day = 1) => ({ op: "create", type: "Show", fields: { dateYear: year, dateMonth: month, dateDay: day, showTypeId } });

describe("agent self-apply setting", () => {
  it("refuses a token's apply with the setting off, and the admin then applies the preview by its number", async () => {
    process.env.AGENT_SELF_APPLY = "";
    const preview = await previewChanges(agentId, { evidence, edits: [createShow(1970)] });
    await expect(applyChanges(agentId, preview.token as string)).rejects.toMatchObject({ code: "forbidden", message: expect.stringContaining("apply it in the admin") });
    expect(await db.show.count()).toBe(0);
    // The refusal spends nothing: the preview stays open for the admin.
    const admin = { id: (await addUser({ email: "admin@example.test", role: "ADMIN" })).id, role: "ADMIN" as const };
    expect(await applyPreviewById(admin, preview.changesetId as number)).toMatchObject({ ok: true });
    expect(await db.show.count()).toBe(1);
  });

  it("is off when the variable is missing", async () => {
    delete process.env.AGENT_SELF_APPLY;
    const preview = await previewChanges(agentId, { evidence, edits: [createShow(1971)] });
    await expect(applyChanges(agentId, preview.token as string)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("lets a token apply its own preview with the setting on", async () => {
    process.env.AGENT_SELF_APPLY = "true";
    const preview = await previewChanges(agentId, { evidence, edits: [createShow(1972)] });
    expect(await applyChanges(agentId, preview.token as string)).toMatchObject({ ok: true });
    expect(await db.show.count()).toBe(1);
  });
});

describe("no edit cap", () => {
  it("previews and applies several hundred edits in one change, within the save's time limit", async () => {
    // 200 shows, each with a set that points at it by a ref: 400 edits, 200 of them linked.
    const edits = Array.from({ length: 200 }, (_, i) => [
      { ...createShow(1960 + (i % 30), 1 + (i % 12), 1 + (i % 28)), ref: `s${i}` },
      { op: "create", type: "Set", fields: { showId: { ref: `s${i}` }, setTypeId, position: 1 } },
    ]).flat();
    const t0 = Date.now();
    const preview = await previewChanges(agentId, { evidence, edits });
    const t1 = Date.now();
    expect(preview.warnings).toEqual([]);
    expect(preview.items).toHaveLength(400);
    const applied = await applyChanges(agentId, preview.token as string);
    const t2 = Date.now();
    expect(applied).toMatchObject({ ok: true });
    expect(await db.show.count()).toBe(200);
    expect(await db.set.count()).toBe(200);
    // The delete of 100 shows with their parts is one change too (the expanded plan has 200 edits).
    const shows = await db.show.findMany({ select: { id: true, rev: true }, take: 100 });
    const removal = await previewChanges(agentId, { evidence, edits: shows.map((s) => ({ op: "delete", type: "Show", id: s.id, rev: s.rev, withParts: true })) });
    const t3 = Date.now();
    expect(removal.warnings).toEqual([]);
    expect(await applyChanges(agentId, removal.token as string)).toMatchObject({ ok: true });
    const t4 = Date.now();
    expect(await db.show.count()).toBe(100);
    expect(await db.set.count()).toBe(100);
    console.log(`400 edits: preview ${t1 - t0} ms, apply ${t2 - t1} ms; delete with parts: preview ${t3 - t2} ms, apply ${t4 - t3} ms`);
  }, 180_000);
});
