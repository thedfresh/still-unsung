import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { applyChanges } from "@/lib/data/changes/apply";
import { previewChanges } from "@/lib/data/changes/preview";
import { getEntityDetail, listEntities } from "@/lib/data/entity-lists";
import { searchPicker } from "@/lib/data/picker";
import { getPublicWork } from "@/lib/data/public/work";
import { getRecord, searchRecords } from "@/lib/data/records";
import { addUser } from "@/lib/data/users";
import { searchWorkSuggestions } from "@/lib/data/work-suggestions";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let agentId: string;
let sourceId: number;
let workKindId: number;

async function makeWork(title: string, extra: { otherNames?: string[]; shownOtherNames?: string[]; matchSpellings?: string[]; isPublic?: boolean } = {}) {
  const entity = await db.entity.create({ data: { kind: "WORK", isPublic: extra.isPublic ?? true } });
  await db.work.create({
    data: { id: entity.id, title, workKindId, otherNames: extra.otherNames ?? [], shownOtherNames: extra.shownOtherNames ?? [], matchSpellings: extra.matchSpellings ?? [] },
  });
  return entity.id;
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
  const source = await db.entity.create({ data: { kind: "SOURCE" } });
  await db.source.create({ data: { id: source.id, zoteroKey: "ZK1", key: "k1", title: "Synthetic notebook", zoteroData: {}, syncedAt: new Date() } });
  sourceId = source.id;
  workKindId = (await db.workKind.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("work names (item 142)", () => {
  it("starts every other name as not shown", async () => {
    const id = await makeWork("Alpha Tune", { otherNames: ["Old Alpha"] });
    expect((await db.work.findUniqueOrThrow({ where: { id } })).shownOtherNames).toEqual([]);
  });

  it("lists only the shown other names on the public work and leaves out the match spellings", async () => {
    const id = await makeWork("Alpha Tune", { otherNames: ["Old Alpha", "Alpha Blues"], shownOtherNames: ["Alpha Blues", "Not An Other Name"], matchSpellings: ["Alfa Toon"] });
    const work = await getPublicWork(id);
    expect(work).toEqual({ id, title: "Alpha Tune", alsoKnownAs: ["Alpha Blues"] });
    const text = JSON.stringify(work);
    expect(text).not.toContain("Alfa Toon");
    expect(text).not.toContain("Old Alpha");
    expect(text).not.toContain("matchSpellings");
  });

  it("returns no public work for a private one", async () => {
    const id = await makeWork("Hidden Tune", { isPublic: false });
    expect(await getPublicWork(id)).toBeNull();
  });

  it("finds a work by a match spelling in the editor's suggestions and shows the title only", async () => {
    const id = await makeWork("Ruben Song", { matchSpellings: ["Rubin Sonq"] });
    const found = await searchWorkSuggestions("rubin sonq");
    expect(found).toMatchObject([{ id, label: "Ruben Song", exact: true, hint: null }]);
    expect(JSON.stringify(found)).not.toContain("Sonq");
    const partial = await searchWorkSuggestions("sonq");
    expect(partial.map((w) => w.label)).toEqual(["Ruben Song"]);
    expect(partial[0].hint).toBeNull();
  });

  it("folds match spellings like other names", async () => {
    await makeWork("Cherise", { matchSpellings: ["Chérise & Co."] });
    expect((await searchWorkSuggestions("cherise co")).map((w) => w.label)).toEqual(["Cherise"]);
  });

  it("still shows an other name as the hint", async () => {
    await makeWork("Delta Song", { otherNames: ["Delta Blues"] });
    expect(await searchWorkSuggestions("delta blues")).toMatchObject([{ label: "Delta Song", hint: "Also called: Delta Blues" }]);
  });

  it("finds a work by an other name or a match spelling in the picker, the admin list and the agent search", async () => {
    await makeWork("Echo Song", { otherNames: ["Echo Hidden"], matchSpellings: ["Ekko Song"] });
    for (const q of ["Echo Hidden", "Ekko"]) {
      expect((await searchPicker("work", q)).map((w) => w.label)).toEqual(["Echo Song"]);
      expect((await listEntities("works", q, "name", 1)).rows.map((r) => [r.name, r.detail])).toEqual([["Echo Song", workKindName(await db.workKind.findFirstOrThrow())]]);
      expect((await searchRecords({ type: "Work", query: q })).map((h) => h.label)).toEqual(['Work "Echo Song"']);
    }
    const hits = await searchPicker("work", "Ekko");
    expect(JSON.stringify(hits)).not.toContain("Ekko");
  });

  it("shows the three kinds apart on the admin page", async () => {
    const id = await makeWork("Foxtrot", { otherNames: ["Fox A", "Fox B"], shownOtherNames: ["Fox A"], matchSpellings: ["Foxtrott"] });
    const detail = await getEntityDetail("works", id);
    const facts = Object.fromEntries(detail?.facts ?? []);
    expect(facts["Other names, shown on the page"]).toBe("Fox A");
    expect(facts["Other names, not shown"]).toBe("Fox B");
    expect(facts["Match spellings (private)"]).toBe("Foxtrott");
  });

  it("reads and writes both lists through the agent tools", async () => {
    const id = await makeWork("Golf Song", { otherNames: ["Golf Alt"] });
    const work = await db.work.findUniqueOrThrow({ where: { id } });
    const preview = await previewChanges(agentId, {
      evidence: { sourceId, place: "page 1" },
      edits: [{ op: "update", type: "Work", id, rev: work.rev, fields: { shownOtherNames: ["Golf Alt"], matchSpellings: ["Golf Sonq"] } }],
    });
    expect(preview.warnings).toEqual([]);
    await applyChanges(agentId, preview.token as string);
    const record = await getRecord("Work", { id });
    expect(record).toMatchObject({ otherNames: ["Golf Alt"], shownOtherNames: ["Golf Alt"], matchSpellings: ["Golf Sonq"] });
  });

  async function tryPreview(edits: unknown[]) {
    return previewChanges(agentId, { evidence: { sourceId, place: "page 1" }, edits });
  }

  it("rejects an update that renames a shown other name and leaves shownOtherNames stale", async () => {
    const id = await makeWork("Hotel Song", { otherNames: ["Hotel Alt"], shownOtherNames: ["Hotel Alt"] });
    const work = await db.work.findUniqueOrThrow({ where: { id } });
    await expect(tryPreview([{ op: "update", type: "Work", id, rev: work.rev, fields: { otherNames: ["Hotel Renamed"] } }])).rejects.toThrow(
      "Shown other names must also be other names: Hotel Alt.",
    );
    expect((await db.work.findUniqueOrThrow({ where: { id } })).otherNames).toEqual(["Hotel Alt"]);
  });

  it("accepts an update that changes both lists together", async () => {
    const id = await makeWork("India Song", { otherNames: ["India Alt"], shownOtherNames: ["India Alt"] });
    const work = await db.work.findUniqueOrThrow({ where: { id } });
    const preview = await tryPreview([{ op: "update", type: "Work", id, rev: work.rev, fields: { otherNames: ["India New"], shownOtherNames: ["India New"] } }]);
    await applyChanges(agentId, preview.token as string);
    expect(await getRecord("Work", { id })).toMatchObject({ otherNames: ["India New"], shownOtherNames: ["India New"] });
  });

  it("rejects a create with a shown name that is not an other name", async () => {
    await expect(
      tryPreview([{ op: "create", type: "Work", fields: { title: "Juliet Song", workKindId, otherNames: ["Juliet Alt"], shownOtherNames: ["Juliet Missing"] } }]),
    ).rejects.toThrow("Shown other names must also be other names: Juliet Missing.");
  });
});

function workKindName(kind: { name: string }): string {
  return kind.name;
}
