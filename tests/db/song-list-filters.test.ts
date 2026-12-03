import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPrisma } from "@/lib/db";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// The song list (P7): only songs Hunter performed, and the three filters. Invented data only.

const db = getPrisma();

const titles = async (params: Record<string, string>) => (await listPublicSongs(parseQuery(songListParamsSchema, params), db)).rows.map((song) => song.title).sort();

beforeAll(async () => {
  await resetDatabase(db);
  const kind = await songWorkKind();
  const wordsRole = await listValue("credit_roles", "name", "words");
  const person = async (name: string, key: string) => {
    const id = await entity("PERSON");
    await row("people", ["id", "name", "key"], [id, name, key]);
    return id;
  };
  const hunter = await person("Robert Hunter", "robert-hunter");
  const pat = await person("Pat Other", "pat-other");
  const sam = await person("Sam Singer", "sam-singer");
  const song = async (title: string, writers: number[], traditional = false) => {
    const id = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId", "traditional"], [id, title, title.toLowerCase().replace(/ /g, "-"), kind, traditional]);
    for (const [position, personId] of writers.entries()) {
      await row("credits", ["id", "workId", "personId", "roleId", "kind", "position"], [await entity("CREDIT"), id, personId, wordsRole, "ATTRIBUTED", position + 1]);
    }
    return id;
  };
  const alpha = await song("Alpha Hunter", [hunter]);
  const beta = await song("Beta Both", [hunter, pat]);
  const gamma = await song("Gamma Other", [pat]);
  const delta = await song("Delta Trad", [], true);
  await song("Epsilon Never", [hunter]);
  const ghost = await person("Gil Ghost", "gil-ghost");
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), beta, sam]);
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), gamma, ghost]);
  const comfortId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [comfortId, "Comfort", "comfort", true]);
  const main = await listValue("set_types", "name", "main", { displayName: "" });
  await row("lineup_entries", ["id", "personId", "bandId", "dateYear", "dateEndYear"], [await entity("LINEUP_ENTRY"), sam, comfortId, 1981, 1981]);
  await addSetlist(await addShow({ slug: "1980-02-04", year: 1980, month: 2, day: 4 }), main, [{ workId: alpha }, { workId: gamma }]);
  await addSetlist(await addShow({ slug: "1981-03-05", year: 1981, month: 3, day: 5, bandId: comfortId }), main, [{ workId: beta }, { workId: delta }]);
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the song list", () => {
  it("lists only songs that were played, and filters by who wrote, who sang and who performed them", async () => {
    expect(await titles({})).toEqual(["Alpha Hunter", "Beta Both", "Delta Trad", "Gamma Other"]);
    expect(await titles({ wrote: "hunter" })).toEqual(["Alpha Hunter"]);
    expect(await titles({ wrote: "hunter-and-others" })).toEqual(["Beta Both"]);
    expect(await titles({ wrote: "others" })).toEqual(["Gamma Other"]);
    expect(await titles({ wrote: "traditional" })).toEqual(["Delta Trad"]);
    expect(await titles({ sang: "Sam" })).toEqual(["Beta Both"]);
    expect(await titles({ with: "Comfort" })).toEqual(["Beta Both", "Delta Trad"]);
    expect(await titles({ sang: "Nobody Known" })).toEqual([]);
  });

  it("does not match a default singer who was never in the lineup", async () => {
    expect(await titles({ sang: "Gil Ghost" })).toEqual([]);
  });
});
