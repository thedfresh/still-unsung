import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { searchPicker } from "@/lib/data/picker";
import { forShow } from "@/lib/data/setlist";
import { find, suggest } from "@/lib/data/search";
import { searchRecords } from "@/lib/data/records";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { searchWorkSuggestions } from "@/lib/data/work-suggestions";
import { getPrisma } from "@/lib/db";
import { parseQuery, songListParamsSchema } from "@/lib/validation/song-list";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// Same-title songs (HSA-320): a song picked from a list of matches adds its writers or
// "traditional" when another work has the same title. Invented data only.

const db = getPrisma();
let kind = 0;
let firstShow = 0;

async function work(title: string, slug: string, over: { traditional?: boolean; isPublic?: boolean } = {}): Promise<number> {
  const id = await entity("WORK", over.isPublic ?? true);
  await row("works", ["id", "title", "slug", "workKindId", "traditional"], [id, title, slug, kind, over.traditional ?? false]);
  return id;
}

async function person(name: string, lastName: string | null): Promise<number> {
  const id = await entity("PERSON");
  await row("people", ["id", "name", "lastName", "key"], [id, name, lastName, `key-${id}`]);
  return id;
}

async function credit(workId: number, personId: number, role: string, position: number, attributed = false): Promise<void> {
  const roleId = await listValue("credit_roles", "name", role);
  await row("credits", ["id", "workId", "personId", "roleId", "kind", "position"], [await entity("CREDIT"), workId, personId, roleId, attributed ? "ATTRIBUTED" : "AS_CREDITED", position]);
}

beforeAll(async () => {
  await resetDatabase(db);
  kind = await songWorkKind();
  const [ann, bo, cy] = [await person("Ann Alder", "Alder"), await person("Bo Birch", null), await person("Cy Cedar", "Cedar")];
  const first = await work("Pine Road", "pine-road");
  await credit(first, ann, "words", 1);
  await credit(first, bo, "music", 2);
  await credit(first, ann, "music", 3);
  await credit(first, cy, "arrangement", 4);
  const second = await work("pine road", "pine-road-2");
  await credit(second, cy, "words", 1);
  await work("Pine Road", "pine-road-3", { traditional: true });
  await work("Pine Road", "pine-road-4"); // no credits, not traditional: plain
  await work("Pine Road", "pine-road-secret", { isPublic: false });
  await work("Lone Tune", "lone-tune");
  const twin = await work("Echo Lane", "echo-lane");
  await credit(twin, ann, "words", 1);
  await work("Echo Lane", "echo-lane-secret", { isPublic: false });
  firstShow = await addShow({ slug: "1980-02-04", year: 1980, month: 2, day: 4 });
  await addSetlist(firstShow, await listValue("set_types", "name", "main", { displayName: "" }), [{ workId: first }]);
});
afterAll(async () => {
  await db.$disconnect();
});

const labels = async (text: string) => (await suggest(text, db)).items.map((item) => item.label).sort();

describe("search results and suggestions", () => {
  it("adds the writers in credit order, each once, to works that share a title", async () => {
    const found = await labels("pine road");
    expect(found).toContain("Pine Road (Alder/Birch)");
    // The last name of a person with none stored is the last word of the name.
    expect(found).toContain("pine road (Cedar)");
  });

  it("adds traditional for a traditional work, and nothing for a work with no credits", async () => {
    const found = await labels("pine road");
    expect(found).toContain("Pine Road (traditional)");
    expect(found).toContain("Pine Road");
  });

  it("leaves a unique title plain, and ignores a private work", async () => {
    expect(await labels("lone tune")).toEqual(["Lone Tune"]);
    expect(await labels("echo lane")).toEqual(["Echo Lane"]);
  });

  it("gives the same labels on the results page", async () => {
    const group = (await find("pine road", db)).groups.find((one) => one.kind === "work");
    expect(group?.items.map((item) => item.label)).toContain("Pine Road (Alder/Birch)");
  });
});

describe("the other places a song is picked", () => {
  it("adds the writers in the admin picker, the setlist suggestions and the MCP search", async () => {
    expect((await searchPicker("work", "pine road", db)).map((choice) => choice.label)).toContain("Pine Road (Alder/Birch)");
    const suggestions = await searchWorkSuggestions("pine road", db);
    expect(suggestions.map((one) => one.listLabel)).toContain("Pine Road (Alder/Birch)");
    // The row of a setlist keeps the plain title.
    expect(suggestions.every((one) => one.label.toLowerCase() === "pine road")).toBe(true);
    const hits = await searchRecords({ type: "Work", query: "pine road" });
    expect(hits.map((hit) => hit.label)).toContain('Work "Pine Road (Alder/Birch)"');
  });

  it("adds the writers in the public song list", async () => {
    const list = await listPublicSongs(parseQuery(songListParamsSchema, { q: "pine road" }), db);
    expect(list.rows.map((one) => one.title)).toContain("Pine Road (Alder/Birch)");
  });
});

describe("a setlist", () => {
  it("still shows the plain title", async () => {
    const [set] = await forShow(firstShow, db);
    expect(set.rows.map((one) => one.workTitle)).toEqual(["Pine Road"]);
  });
});
