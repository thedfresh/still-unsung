import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getRecord, reportSearch, searchRecords } from "@/lib/data/records";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let workKindId: number;

async function makeWork(title: string, extra: { otherNames?: string[]; matchSpellings?: string[]; legacyId?: string } = {}) {
  const entity = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: entity.id, title, workKindId, otherNames: extra.otherNames ?? [], matchSpellings: extra.matchSpellings ?? [], legacyId: extra.legacyId } });
  return entity.id;
}

async function addExternalId(entityId: number, system: string, value: string) {
  const purpose = (await db.linkSystem.findFirstOrThrow()).purpose;
  const linkSystem = await db.linkSystem.upsert({ where: { name: system }, update: {}, create: { name: system, purpose } });
  await db.externalId.create({ data: { entityId, linkSystemId: linkSystem.id, value } });
}

async function search(query: string, type = "Work") {
  return reportSearch(await searchRecords({ type, query }));
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  workKindId = (await db.workKind.findFirstOrThrow()).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("search_records finds a record before the agent cites or edits it (item 42)", () => {
  it("finds a work by its title and says so", async () => {
    const id = await makeWork("Alpha Tune");
    expect(await search("alpha")).toMatchObject({ found: "one", note: "", hits: [{ id, matchedBy: ["title"] }] });
  });

  it("finds a work by an other name and says which one", async () => {
    const id = await makeWork("Beta Tune", { otherNames: ["Beta Blues"] });
    expect(await search("beta blues")).toMatchObject({ found: "one", hits: [{ id, matchedBy: ["other name: Beta Blues"] }] });
  });

  it("finds a work by a match spelling", async () => {
    const id = await makeWork("Gamma Tune", { matchSpellings: ["Gama Toon"] });
    expect(await search("gama")).toMatchObject({ found: "one", hits: [{ id, matchedBy: ["match spelling: Gama Toon"] }] });
  });

  it("finds a record by an external ID and names the system", async () => {
    const id = await makeWork("Delta Tune");
    await addExternalId(id, "Synthetic Archive", "synthetic-1978-05-23");
    expect(await search("synthetic-1978")).toMatchObject({
      found: "one",
      hits: [{ id, matchedBy: ["external ID: Synthetic Archive synthetic-1978-05-23"] }],
    });
  });

  it("finds a record by an old import ID", async () => {
    const id = await makeWork("Epsilon Tune", { legacyId: "events:584" });
    expect(await search("events:584")).toMatchObject({ found: "one", hits: [{ id, legacyId: "events:584", matchedBy: ["old ID"] }] });
  });

  it("matches an old ID exactly, so events:12 does not find events:120", async () => {
    const id = await makeWork("Kappa Tune", { legacyId: "events:12" });
    await makeWork("Kappa Waltz", { legacyId: "events:120" });
    await makeWork("Kappa Reel", { legacyId: "events:121" });
    expect(await search("events:12")).toMatchObject({ found: "one", hits: [{ id, legacyId: "events:12", matchedBy: ["old ID"] }] });
    expect(await search("EVENTS:12")).toMatchObject({ found: "one", hits: [{ id }] });
  });

  it("finds a person by an other name and a source by an other name or Zotero key", async () => {
    const person = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: person.id, name: "Pat Sample", key: "pat-sample", otherNames: ["Patty S."] } });
    expect(await search("patty", "Person")).toMatchObject({ found: "one", hits: [{ id: person.id, matchedBy: ["other name: Patty S."] }] });
    const source = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({
      data: { id: source.id, zoteroKey: "ZK9", key: "sample-list", otherNames: ["Sample Listing"], title: "Synthetic notebook", zoteroData: {}, syncedAt: new Date() },
    });
    expect(await search("sample listing", "Source")).toMatchObject({ found: "one", hits: [{ id: source.id }] });
    expect(await search("ZK9", "Source")).toMatchObject({ found: "one", hits: [{ id: source.id, matchedBy: ["Zotero key"] }] });
  });

  it("says several when more than one record matches, and tells the agent to ask", async () => {
    await makeWork("Zeta Tune");
    await makeWork("Zeta Waltz", { otherNames: ["Tune of Zeta"] });
    const found = await search("zeta");
    expect(found.found).toBe("several");
    expect(found.hits).toHaveLength(2);
    expect(found.note).toContain("ask the user");
  });

  it("says several when a title and an other name belong to two records", async () => {
    await makeWork("Eta Tune");
    await makeWork("Other Song", { otherNames: ["Eta Tune"] });
    expect((await search("eta tune")).found).toBe("several");
  });

  it("says none when nothing matches, and tells the agent to ask", async () => {
    await makeWork("Theta Tune");
    const found = await search("no such record");
    expect(found).toMatchObject({ found: "none", hits: [] });
    expect(found.note).toContain("ask the user");
  });

  it("still reads the hit it found", async () => {
    const id = await makeWork("Iota Tune", { legacyId: "works:7" });
    const [hit] = (await search("works:7")).hits;
    expect(await getRecord("Work", { id: hit.id as number })).toMatchObject({ id });
  });
});
