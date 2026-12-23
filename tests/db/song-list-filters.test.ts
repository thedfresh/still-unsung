import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPrisma } from "@/lib/db";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// The song list: only songs Hunter performed, and the three filters. Invented data only.

const db = getPrisma();

const titles = async (params: Record<string, string>) => (await listPublicSongs(parseQuery(songListParamsSchema, params), db)).rows.map((song) => song.title).sort();

beforeAll(async () => {
  await resetDatabase(db);
  const kind = await songWorkKind();
  const wordsRole = await listValue("credit_roles", "name", "words");
  const person = async (name: string, key: string, isPublic = true) => {
    const id = await entity("PERSON", isPublic);
    await row("people", ["id", "name", "key", "slug"], [id, name, key, key]);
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
  const zeta = await song("Zeta Fragment", [hunter]);
  const eta = await song("Eta Quoted", [hunter]);
  const ghost = await person("Gil Ghost", "gil-ghost");
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), beta, sam]);
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), gamma, ghost]);
  const comfortId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [comfortId, "Comfort", "comfort", true]);
  const main = await listValue("set_types", "name", "main", { displayName: "" });
  await row("lineup_entries", ["id", "personId", "bandId", "dateYear", "dateEndYear"], [await entity("LINEUP_ENTRY"), sam, comfortId, 1981, 1981]);
  // A private person in the same lineup, who sings a song by default too.
  const vic = await person("Vic Hidden", "vic-hidden", false);
  await row("lineup_entries", ["id", "personId", "bandId", "dateYear", "dateEndYear"], [await entity("LINEUP_ENTRY"), vic, comfortId, 1981, 1981]);
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), delta, vic]);
  // A public band with no show: no name to pick.
  await row("bands", ["id", "name", "slug", "isHunterBand"], [await entity("BAND"), "Idle Band", "idle-band", false]);
  await addSetlist(await addShow({ slug: "1980-02-04", year: 1980, month: 2, day: 4 }), main, [{ workId: alpha }, { workId: gamma }]);
  await addSetlist(await addShow({ slug: "1981-03-05", year: 1981, month: 3, day: 5, bandId: comfortId }), main, [{ workId: beta }, { workId: delta }]);
  // Heard only (HSA-581): a fragment at two shows, and a quote inside Alpha's play.
  await addSetlist(await addShow({ slug: "1982-01-02", year: 1982, month: 1, day: 2 }), main, [{ workId: zeta, extent: "FRAGMENT" }]);
  const { segmentIds } = await addSetlist(await addShow({ slug: "1983-05-06", year: 1983, month: 5, day: 6 }), main, [{ workId: zeta, extent: "FRAGMENT" }, { workId: alpha }]);
  const quotes = await listValue("reference_kinds", "name", "quotes", { ruleKey: "quotes" });
  await row("references", ["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE"), segmentIds[1], eta, quotes]);
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the song list", () => {
  it("lists only songs that were played or heard, and filters by who wrote, who sang and who performed them", async () => {
    expect(await titles({})).toEqual(["Alpha Hunter", "Beta Both", "Delta Trad", "Eta Quoted", "Gamma Other", "Zeta Fragment"]);
    expect(await titles({ wrote: "hunter" })).toEqual(["Alpha Hunter", "Eta Quoted", "Zeta Fragment"]);
    expect(await titles({ wrote: "hunter-and-others" })).toEqual(["Beta Both"]);
    expect(await titles({ wrote: "others" })).toEqual(["Gamma Other"]);
    expect(await titles({ wrote: "traditional" })).toEqual(["Delta Trad"]);
    expect(await titles({ sang: "sam-singer" })).toEqual(["Beta Both"]);
    expect(await titles({ with: "band:comfort" })).toEqual(["Beta Both", "Delta Trad"]);
    expect(await titles({ with: "person:sam-singer" })).toEqual(["Beta Both", "Delta Trad"]);
  });

  it("picks one record: a value that is not a name of the list is no filter (user, 2026-12-23)", async () => {
    const all = await titles({});
    // Part of a name is not a pick, and a person's slug is not a band's.
    expect(await titles({ sang: "Sam" })).toEqual(all);
    expect(await titles({ with: "comfort" })).toEqual(all);
    expect(await titles({ with: "band:sam-singer" })).toEqual(all);
  });

  it("gives the names to pick from: public singers, then the bands with a show and the people of a lineup, never Hunter or a private person", async () => {
    const { names } = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    expect(names.sang).toEqual([
      { value: "robert-hunter", label: "Robert Hunter" },
      { value: "sam-singer", label: "Sam Singer" },
    ]);
    expect(names.with).toEqual([
      { value: "band:comfort", label: "Comfort", group: "Bands" },
      { value: "person:sam-singer", label: "Sam Singer", group: "People" },
    ]);
    expect(JSON.stringify(names)).not.toMatch(/Vic|vic-hidden|Idle/);
    expect(await titles({ sang: "vic-hidden" })).toEqual(await titles({}));
  });

  it("lists a song only heard with no plays, how it was heard, and its first and last show where heard (HSA-581)", async () => {
    const { rows } = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    const of = (title: string) => rows.find((song) => song.title === title)!;
    expect(of("Zeta Fragment")).toMatchObject({ plays: 0, heardOnly: ["fragment"], first: { slug: "1982-01-02" }, last: { slug: "1983-05-06" } });
    expect(of("Eta Quoted")).toMatchObject({ plays: 0, heardOnly: ["quote"], first: { slug: "1983-05-06" }, last: { slug: "1983-05-06" } });
    // A song with a counted play keeps its plays and dates, and no pill.
    expect(of("Alpha Hunter")).toMatchObject({ plays: 2, heardOnly: [], first: { slug: "1980-02-04" }, last: { slug: "1983-05-06" } });
  });

  it("does not match a default singer who was never in the lineup", async () => {
    expect(await titles({ sang: "gil-ghost" })).toEqual(await titles({}));
    expect((await listPublicSongs(parseQuery(songListParamsSchema, {}), db)).names.sang.map((name) => name.label)).not.toContain("Gil Ghost");
  });
});
