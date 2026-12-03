import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { reportSearch, searchRecords } from "@/lib/data/records";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let workKindId: number;

async function makeWork(title: string, extra: { otherNames?: string[]; matchSpellings?: string[]; legacyId?: string } = {}) {
  const entity = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: entity.id, title, workKindId, otherNames: extra.otherNames ?? [], matchSpellings: extra.matchSpellings ?? [], legacyId: extra.legacyId } });
  return entity.id;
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
});
