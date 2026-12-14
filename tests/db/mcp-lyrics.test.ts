import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createContentMcpServer } from "@/lib/mcp/server";
import { seedLists } from "../../prisma/seed/index.ts";
import { getLyricsData } from "@/lib/data/lyrics/read";
import { lyricUses } from "@/lib/data/lyrics/uses";
import { getPrisma } from "@/lib/db";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// The MCP lyric reads (HSA-368): `get_lyrics` (getLyricsData), a work's whole lyric state, and
// `lyric_uses` (lyricUses), the rows that use one lyric record. Invented data only.

const db = getPrisma();
const counter = queryCounter();
let sourceId: number;

beforeAll(async () => {
  await counter.client.$connect();
});
beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ sourceId } = await seedAgentSource(db));
});
afterAll(async () => {
  await counter.client.$disconnect();
  await db.$disconnect();
});

const setTypeId = async () => (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id;

/** A row of "Test Song" on its own show by "Test Band", at row 2 of set 1 (a spoken row comes first). */
async function row(workId: number, bandId: number, day: number, wordsVersionId: number) {
  const showId = await addShow({ slug: `1981-03-${day}`, year: 1981, month: 3, day, bandId });
  const setId = await addSet(showId, await setTypeId());
  await addSegment(setId, "a", { workId: null, delivery: "SPOKEN" });
  const segmentId = await addSegment(setId, "b", { workId });
  await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId } });
  return segmentId;
}

/**
 * "Test Song": two words versions (the book one is the standard), five passages, two variants of
 * the book version, and three rows. The rows are made out of date order: the 15th, the 14th, the 16th.
 */
async function testSong() {
  const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Test Song", workKindId: await songWorkKind() } })).id;
  const book = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "book words", wordsFrom: "BOOK", wordsSourceId: sourceId, wordsPlace: "p. 12" } })).id;
  const sung = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "performed words", wordsFrom: "PERFORMANCES" } })).id;
  await db.work.update({ where: { id: workId }, data: { displayVersionId: book } });
  await db.versionBasis.create({ data: { id: await entity("VERSION_BASIS"), versionId: sung, basedOnId: book } });
  await db.citation.create({ data: { entityId: book, aspect: "VERSION_WORDING", sourceId, place: "p. 12" } });
  await db.citation.create({ data: { entityId: book, sourceId } });

  const passage = async (label: string, role: "VERSE" | "CHORUS" | "BRIDGE") => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label, role } })).id;
  const [verse1, chorus, verse2, verse3, bridge] = [await passage("verse 1", "VERSE"), await passage("chorus", "CHORUS"), await passage("verse 2", "VERSE"), await passage("verse 3", "VERSE"), await passage("bridge", "BRIDGE")];
  const places: Array<[number, string, boolean]> = [[verse1, "line one of verse one", true], [chorus, "line one of the chorus", true], [verse2, "line one of verse two", true], [chorus, "line one of the chorus", false], [verse3, "line one of verse three", true]];
  for (const [index, [passageId, wording, startsStanza]] of places.entries()) {
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: book, position: index + 1, passageId, wording, startsStanza } });
  }
  await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: sung, position: 1, passageId: verse1, wording: "a sung line one" } });

  const variant = async (name: string) => (await db.variant.create({ data: { id: await entity("VARIANT"), versionId: book, name } })).id;
  const [long, short] = [await variant("long ending"), await variant("short ending")];
  await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: long, passageId: verse3, change: "CHANGED", wording: "a longer line" } });
  await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: short, passageId: bridge, change: "LEFT_OUT" } });

  const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
  const [fifteenth, fourteenth, sixteenth] = [await row(workId, bandId, 15, book), await row(workId, bandId, 14, book), await row(workId, bandId, 16, sung)];
  const tick = async (segmentId: number, variantId: number) => (await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId, variantId } })).id;
  const ticks = [await tick(fifteenth, long), await tick(fourteenth, long)];
  for (const segmentId of [fourteenth, sixteenth]) await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId, position: 1, passageId: verse1 } });
  await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId: sixteenth, role: "HARMONY", passageId: bridge } });
  const aside = (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: sixteenth, description: "a spoken aside", wording: "a word as sung" } })).id;
  const flub = (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: fourteenth, passageId: verse2, change: "CHANGED", description: "a flubbed line" } })).id;
  return { workId, book, sung, verse1, chorus, verse2, verse3, bridge, long, short, fifteenth, fourteenth, sixteenth, ticks, aside, flub };
}

describe("get_lyrics", () => {
  it("reads a work's whole lyric state, each record with its id and rev, in a fixed number of queries", async () => {
    const song = await testSong();
    counter.reset();
    const data = await getLyricsData(song.workId, counter.client);
    const queries = counter.count();
    if (!data) throw new Error("no lyrics data");

    expect(data.work).toEqual({ id: song.workId, rev: 1, title: "Test Song", displayVersionId: song.book, lyricsGroomed: false });

    // The versions: every field, where the words are taken from, the citation counts by aspect, what each is based on.
    const [book, sung] = data.versions;
    expect(book).toMatchObject({ id: song.book, rev: 1, name: "book words", versionOf: "WORDS", wordsFrom: "BOOK", wordsSourceId: sourceId, wordsSource: { id: sourceId, title: "Synthetic notebook" }, wordsPlace: "p. 12", wordingPublic: false, publicMark: true, pageText: "" });
    expect(book.citationCounts).toEqual({ VERSION_WORDING: 1, WHOLE_RECORD: 1 });
    expect(book.basedOn).toEqual([]);
    expect(sung).toMatchObject({ id: song.sung, wordsFrom: "PERFORMANCES", wordsSource: null, wordsPlace: null, citationCounts: {} });
    expect(sung.basedOn).toEqual([expect.objectContaining({ basedOnId: song.book, basedOnName: "book words", rev: 1 })]);

    // The places in order, with their wording and stanza marks.
    expect(book.places.map((place) => [place.position, place.passage, place.wording, place.startsStanza])).toEqual([
      [1, "verse 1", "line one of verse one", true],
      [2, "chorus", "line one of the chorus", true],
      [3, "verse 2", "line one of verse two", true],
      [4, "chorus", "line one of the chorus", false],
      [5, "verse 3", "line one of verse three", true],
    ]);
    expect(book.places.every((place) => typeof place.id === "number" && place.rev === 1)).toBe(true);
    expect(sung.places).toEqual([expect.objectContaining({ passage: "verse 1", wording: "a sung line one" })]);

    // The variants: their passages, and the rows that tick them by show date. One no row ticks.
    const [long, short] = book.variants;
    expect(long).toMatchObject({ id: song.long, rev: 1, name: "long ending", usedAtWords: "used at 2 shows" });
    expect(long.passages).toEqual([expect.objectContaining({ passageId: song.verse3, passage: "verse 3", change: "CHANGED", wording: "a longer line", rev: 1 })]);
    expect(long.usedAt.map((use) => [use.line, use.tickId, use.tickRev])).toEqual([
      ["1981-03-14 · Test Band · set 1, row 2", song.ticks[1], 1],
      ["1981-03-15 · Test Band · set 1, row 2", song.ticks[0], 1],
    ]);
    expect(long.usedAt[0]).toMatchObject({ segmentId: song.fourteenth, date: "1981-03-14", band: "Test Band", set: 1, row: 2, song: "Test Song" });
    expect(short).toMatchObject({ name: "short ending", usedAt: [], usedAtWords: "used at no show" });
    expect(sung.variants).toEqual([]);

    // The passages and where each is used.
    const used = Object.fromEntries(data.passages.map((passage) => [passage.label, passage.used]));
    expect(used["verse 1"]).toEqual({ places: 2, variants: 0, rows: 2, renditions: 0, singers: 0, credits: 0 });
    expect(used.chorus).toEqual({ places: 2, variants: 0, rows: 0, renditions: 0, singers: 0, credits: 0 });
    expect(used["verse 2"]).toEqual({ places: 1, variants: 0, rows: 1, renditions: 1, singers: 0, credits: 0 });
    expect(used["verse 3"]).toEqual({ places: 1, variants: 1, rows: 0, renditions: 0, singers: 0, credits: 0 });
    expect(used.bridge).toEqual({ places: 0, variants: 1, rows: 1, renditions: 0, singers: 1, credits: 0 });
    expect(data.passages[0]).toMatchObject({ id: song.verse1, rev: 1, kind: "FIXED", role: "VERSE" });

    // The renditions, by show date, with their row.
    expect(data.renditions.map((rendition) => [rendition.id, rendition.description, rendition.passage, rendition.row.line])).toEqual([
      [song.flub, "a flubbed line", "verse 2", "1981-03-14 · Test Band · set 1, row 2"],
      [song.aside, "a spoken aside", null, "1981-03-16 · Test Band · set 1, row 2"],
    ]);
    expect(data.renditions[1]).toMatchObject({ rev: 1, wording: "a word as sung" });

    // A larger work takes the same number of queries.
    const more = await row(song.workId, (await db.band.findFirstOrThrow()).id, 17, song.book);
    await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId: more, variantId: song.short } });
    await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: more, description: "another aside" } });
    await db.passage.create({ data: { id: await entity("PASSAGE"), workId: song.workId, label: "verse 4", role: "VERSE" } });
    await db.variant.create({ data: { id: await entity("VARIANT"), versionId: song.sung, name: "third ending" } });
    counter.reset();
    const larger = await getLyricsData(song.workId, counter.client);
    expect(counter.count()).toBe(queries);
    expect(queries).toBeLessThanOrEqual(10);
    expect(larger?.versions[0].variants[1].usedAtWords).toBe("used at 1 show");
    expect(larger?.renditions).toHaveLength(3);
  });

  it("gives null for a work that does not exist", async () => {
    expect(await getLyricsData(999999)).toBeNull();
  });
});

describe("the MCP tools", () => {
  it("get_lyrics and lyric_uses answer through the server; an unknown work is not found", async () => {
    const song = await testSong();
    const agent = await db.user.findFirstOrThrow({ where: { role: "AGENT" } });
    const server = createContentMcpServer({ id: agent.id, email: agent.email, name: null, role: "AGENT", via: "token" });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0" });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    try {
      expect(client.getInstructions()).toContain("get_lyrics");
      const call = async (name: string, args: Record<string, unknown>) => {
        const result = (await client.callTool({ name, arguments: args })) as { content: Array<{ text: string }>; isError?: boolean };
        return { error: result.isError ?? false, body: JSON.parse(result.content[0].text) as Record<string, unknown> };
      };
      const lyrics = await call("get_lyrics", { workId: song.workId });
      expect(lyrics.error).toBe(false);
      expect(lyrics.body).toMatchObject({ work: { id: song.workId, displayVersionId: song.book } });
      expect(await call("get_lyrics", { workId: 999999 })).toMatchObject({ error: true, body: { error: { code: "not_found" } } });
      const uses = await call("lyric_uses", { type: "Variant", id: song.long });
      // A wrong ID, or the ID of a record of another type, is not found: never "no row uses it".
      expect(await call("lyric_uses", { type: "Passage", id: 999999 })).toMatchObject({ error: true, body: { error: { code: "not_found" } } });
      expect(await call("lyric_uses", { type: "Passage", id: song.long })).toMatchObject({ error: true, body: { error: { code: "not_found" } } });
      expect(uses.body).toEqual([expect.objectContaining({ line: "1981-03-14 · Test Band · set 1, row 2" }), expect.objectContaining({ line: "1981-03-15 · Test Band · set 1, row 2" })]);
    } finally {
      await client.close();
    }
  });
});

describe("lyric_uses", () => {
  it("lists the rows that use a passage, a variant, a version or a rendition, by show date", async () => {
    const song = await testSong();
    const lines = async (type: "Passage" | "Variant" | "Version" | "Rendition", id: number) => ((await lyricUses(type, id, db)) ?? []).map((use) => [use.line, use.through.map((link) => link.type)]);
    expect(await lines("Passage", song.verse1)).toEqual([
      ["1981-03-14 · Test Band · set 1, row 2", ["PortionEntry"]],
      ["1981-03-16 · Test Band · set 1, row 2", ["PortionEntry"]],
    ]);
    expect(await lines("Passage", song.bridge)).toEqual([["1981-03-16 · Test Band · set 1, row 2", ["VocalEntry"]]]);
    expect(await lines("Passage", song.verse2)).toEqual([["1981-03-14 · Test Band · set 1, row 2", ["Rendition"]]]);
    expect(await lines("Passage", song.chorus)).toEqual([]);
    expect(await lines("Variant", song.long)).toEqual([
      ["1981-03-14 · Test Band · set 1, row 2", ["SegmentVariant"]],
      ["1981-03-15 · Test Band · set 1, row 2", ["SegmentVariant"]],
    ]);
    expect(await lines("Variant", song.short)).toEqual([]);
    expect(await lines("Version", song.sung)).toEqual([["1981-03-16 · Test Band · set 1, row 2", ["Segment.wordsVersionId"]]]);
    expect(await lines("Version", song.book)).toHaveLength(2);
    expect(await lines("Rendition", song.aside)).toEqual([["1981-03-16 · Test Band · set 1, row 2", ["Rendition"]]]);
    const [use] = (await lyricUses("Variant", song.long, db)) ?? [];
    expect(await lyricUses("Version", 999999, db)).toBeNull();
    expect(use).toMatchObject({ segmentId: song.fourteenth, date: "1981-03-14", band: "Test Band", set: 1, row: 2, song: "Test Song", through: [{ type: "SegmentVariant", id: song.ticks[1] }] });
  });

  it("links a row once for each column when its words and its tune both come from the version", async () => {
    const song = await testSong();
    await db.segment.update({ where: { id: song.fourteenth }, data: { tuneVersionId: song.book } });
    const uses = (await lyricUses("Version", song.book, db)) ?? [];
    expect(uses.find((use) => use.segmentId === song.fourteenth)?.through).toEqual([
      { type: "Segment.wordsVersionId", id: song.fourteenth },
      { type: "Segment.tuneVersionId", id: song.fourteenth },
    ]);
    expect(uses.find((use) => use.segmentId === song.fifteenth)?.through).toEqual([{ type: "Segment.wordsVersionId", id: song.fifteenth }]);
  });
});
