import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { forShow } from "@/lib/data/setlist";
import { suggest } from "@/lib/data/search";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// Same-title works (HSA-320, HSA-510): a work picked from a list of matches adds the words its slug
// adds (item 188) when another work has the same title: "song" for Hunter's song, the kind for his
// other kinds, the first writer for a work by others, "traditional". Invented data only.

const db = getPrisma();
let kind = 0;
let firstShow = 0;

async function work(title: string, slug: string, over: { traditional?: boolean; isPublic?: boolean; kindId?: number } = {}): Promise<number> {
  const id = await entity("WORK", over.isPublic ?? true);
  await row("works", ["id", "title", "slug", "workKindId", "traditional"], [id, title, slug, over.kindId ?? kind, over.traditional ?? false]);
  return id;
}

async function person(name: string, lastName: string | null, key?: string): Promise<number> {
  const id = await entity("PERSON");
  await row("people", ["id", "name", "lastName", "key"], [id, name, lastName, key ?? `key-${id}`]);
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
  await work("Pine Road", "pine-road-4"); // no writer, not traditional: adds its kind
  await work("Pine Road", "pine-road-secret", { isPublic: false });
  await work("Lone Tune", "lone-tune");
  const twin = await work("Echo Lane", "echo-lane");
  await credit(twin, ann, "words", 1);
  await work("Echo Lane", "echo-lane-secret", { isPublic: false });
  const hunter = await person("Robert Hunter", "Hunter", "robert-hunter");
  const suite = await listValue("work_kinds", "name", "suite");
  const bendSong = await work("River Bend", "river-bend");
  await credit(bendSong, hunter, "words", 1);
  const bendSuite = await work("River Bend", "river-bend-suite", { kindId: suite });
  await credit(bendSuite, hunter, "words", 1);
  firstShow = await addShow({ slug: "1980-02-04", year: 1980, month: 2, day: 4 });
  await addSetlist(firstShow, await listValue("set_types", "name", "main", { displayName: "" }), [{ workId: first }]);
});
afterAll(async () => {
  await db.$disconnect();
});

const labels = async (text: string) => (await suggest(text, db)).items.map((item) => item.label).sort();

describe("search results and suggestions", () => {
  it("adds the first writer of a work by others, traditional, or the kind of a work with no writer", async () => {
    expect(await labels("pine road")).toEqual(["Pine Road (Alder)", "pine road (Cedar)", "Pine Road (song)", "Pine Road (traditional)"].sort());
  });

  it("adds song to Hunter's song and the kind to his other works of that title", async () => {
    expect(await labels("river bend")).toEqual(["River Bend (song)", "River Bend (suite)"]);
  });

  it("keeps a title plain when only a private work shares it", async () => {
    expect(await labels("echo lane")).toEqual(["Echo Lane"]);
  });
});

describe("a setlist", () => {
  it("still shows the plain title", async () => {
    const [set] = await forShow(firstShow, db);
    expect(set.rows.map((one) => one.workTitle)).toEqual(["Pine Road"]);
  });
});
