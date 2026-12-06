import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { applyChanges } from "@/lib/data/changes/apply";
import { previewChanges } from "@/lib/data/changes/preview";
import { previewUndo } from "@/lib/data/changes/undo";
import { buildActionEdits, type CompoundAction } from "@/lib/data/compound/actions";
import { getPrisma } from "@/lib/db";
import { createContentMcpServer } from "@/lib/mcp/server";
import type { CurrentUser } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-375: promote variants into a new version, through the agent's `preview_action`
// (`promote_variants`): one changeset, one undo. Invented data only: "Test Song".

const db = getPrisma();
let agent: CurrentUser;
const own = { ownKnowledge: true };

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const { agentId } = await seedAgentSource(db);
  agent = { id: agentId, email: "agent@example.test", name: null, role: "AGENT", via: "token" };
});
afterAll(async () => {
  await db.$disconnect();
});

const setTypeId = async () => (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id;

/**
 * "Test Song": a book version (the standard) with four places (verse 1, chorus, verse 2, chorus)
 * and three variants: "first change" changes verse 1, "second change" changes verse 2, and
 * "other change" also changes verse 2. A performed version has one variant of its own.
 */
async function testSong() {
  const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Test Song", workKindId: await songWorkKind() } })).id;
  const book = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "book words" } })).id;
  const elsewhere = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "other words", wordsFrom: "PERFORMANCES" } })).id;
  await db.work.update({ where: { id: workId }, data: { displayVersionId: book } });
  const passage = async (label: string, role: "VERSE" | "CHORUS") => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label, role } })).id;
  const [verse1, chorus, verse2] = [await passage("verse 1", "VERSE"), await passage("chorus", "CHORUS"), await passage("verse 2", "VERSE")];
  const places: Array<[number, string, boolean]> = [[verse1, "line one of verse one", true], [chorus, "line one of the chorus", true], [verse2, "line one of verse two", true], [chorus, "line one of the chorus", false]];
  for (const [index, [passageId, wording, startsStanza]] of places.entries()) {
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: book, position: index + 1, passageId, wording, startsStanza } });
  }
  const variant = async (versionId: number, name: string, passageId: number, wording: string) => {
    const id = (await db.variant.create({ data: { id: await entity("VARIANT"), versionId, name } })).id;
    await db.variantPassage.create({ data: { id: await entity("VARIANT_PASSAGE"), variantId: id, passageId, change: "CHANGED", wording } });
    return id;
  };
  const first = await variant(book, "first change", verse1, "a new line for verse one");
  const second = await variant(book, "second change", verse2, "a new line for verse two");
  const other = await variant(book, "other change", verse2, "another line for verse two");
  const foreign = await variant(elsewhere, "foreign change", verse1, "a foreign line");
  const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
  return { workId, book, elsewhere, verse1, chorus, verse2, first, second, other, foreign, bandId };
}

type Song = Awaited<ReturnType<typeof testSong>>;

/** A show on 1981-03-`day` with one set of `count` rows of "Test Song", each on the book words and ticking `variantIds`. */
async function rows(song: Song, day: number, count: number, variantIds: number[]): Promise<number[]> {
  const showId = await addShow({ slug: `1981-03-${day}`, year: 1981, month: 3, day, bandId: song.bandId });
  const setId = await addSet(showId, await setTypeId());
  const ids: number[] = [];
  for (let i = 0; i < count; i++) {
    const segmentId = await addSegment(setId, `a${String(i).padStart(3, "0")}`, { workId: song.workId });
    await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: song.book } });
    for (const variantId of variantIds) await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId, variantId } });
    ids.push(segmentId);
  }
  return ids;
}

/** Everything a promotion can touch, without the version numbers and times that a save and an undo move on. */
async function snapshot() {
  const strip = <T extends object>(list: T[]) => list.map((row) => ({ ...row, rev: undefined, updatedAt: undefined }));
  return {
    works: strip(await db.work.findMany({ orderBy: { id: "asc" } })),
    versions: strip(await db.version.findMany({ orderBy: { id: "asc" } })),
    places: strip(await db.versionPassage.findMany({ orderBy: { id: "asc" } })),
    bases: strip(await db.versionBasis.findMany({ orderBy: { id: "asc" } })),
    variants: strip(await db.variant.findMany({ orderBy: { id: "asc" } })),
    segments: strip(await db.segment.findMany({ orderBy: { id: "asc" } })),
    ticks: strip(await db.segmentVariant.findMany({ orderBy: { id: "asc" } })),
    renditions: strip(await db.rendition.findMany({ orderBy: { id: "asc" } })),
    citations: strip(await db.citation.findMany({ orderBy: { id: "asc" } })),
  };
}

/** Preview one action as the agent, and apply it. Returns the changeset. */
async function agentApplies(action: CompoundAction): Promise<number> {
  const preview = await previewChanges(agent, { evidence: own, edits: await buildActionEdits(action), counted: 1 });
  expect(preview.warnings).toEqual([]);
  const result = await applyChanges(agent, preview.token!);
  if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
  return result.changesetId;
}

async function agentUndoes(changesetId: number): Promise<void> {
  const preview = await previewUndo(agent, changesetId);
  expect(preview.warnings).toEqual([]);
  const result = await applyChanges(agent, preview.token!);
  if (!result.ok) throw new Error(`not undone: ${JSON.stringify(result)}`);
}

const newVersionOf = async (song: Song, name: string) => db.version.findFirstOrThrow({ where: { workId: song.workId, name }, include: { passages: { orderBy: { position: "asc" } }, basedOn: true } });

describe("promote_variants", () => {
  it("repoints the full rows, moves a partial row with its rendition, leaves the others, and keeps the standard version; Undo restores exactly", async () => {
    const song = await testSong();
    const [full] = await rows(song, 14, 1, [song.first, song.second]);
    const [missing] = await rows(song, 15, 1, [song.first]);
    const [extra] = await rows(song, 16, 1, [song.first, song.second, song.other]);
    const [left] = await rows(song, 17, 1, [song.second]);
    const recordingId = (await db.recording.create({ data: { id: await entity("RECORDING"), showId: (await db.show.findFirstOrThrow({ where: { dateDay: 14 } })).id } })).id;
    const before = await snapshot();

    const changesetId = await agentApplies({
      action: "promote_variants",
      variantIds: [song.first, song.second],
      version: { name: "Later words", recordings: [{ recordingId, place: "set 1, row 1" }] },
      choices: { [missing]: { move: true, renditions: [{ passageId: song.verse2, description: "sang the old verse two" }] }, [extra]: "leave" },
    });

    // The new version: filled from the old one with the variants' words, based on it, from his performances, private.
    const made = await newVersionOf(song, "Later words");
    expect(made).toMatchObject({ versionOf: "WORDS", wordsFrom: "PERFORMANCES", wordsSourceId: null, wordingPublic: false, wordingReviewed: false });
    expect(made.passages.map((p) => [p.position, p.passageId, p.wording, p.startsStanza])).toEqual([
      [1, song.verse1, "a new line for verse one", true],
      [2, song.chorus, "line one of the chorus", true],
      [3, song.verse2, "a new line for verse two", true],
      [4, song.chorus, "line one of the chorus", false],
    ]);
    expect(made.basedOn.map((b) => b.basedOnId)).toEqual([song.book]);
    expect(await db.citation.findMany({ where: { entityId: made.id } })).toEqual([expect.objectContaining({ aspect: "VERSION_WORDING", recordingId, place: "set 1, row 1" })]);

    // The rows: full and moved rows point at it and lose the old version's ticks; the rest stay.
    const segment = (id: number) => db.segment.findUniqueOrThrow({ where: { id }, include: { variants: true, renditions: true } });
    expect(await segment(full)).toMatchObject({ wordsVersionId: made.id, variants: [], renditions: [] });
    expect(await segment(missing)).toMatchObject({ wordsVersionId: made.id, variants: [], renditions: [expect.objectContaining({ passageId: song.verse2, description: "sang the old verse two" })] });
    expect((await segment(extra)).wordsVersionId).toBe(song.book);
    expect((await segment(extra)).variants.map((t) => t.variantId).sort()).toEqual([song.first, song.second, song.other].sort());
    expect(await segment(left)).toMatchObject({ wordsVersionId: song.book, variants: [expect.objectContaining({ variantId: song.second })] });

    // The variants stay on the old version, and the standard version does not change.
    expect((await db.variant.findMany({ where: { id: { in: [song.first, song.second] } } })).map((v) => v.versionId)).toEqual([song.book, song.book]);
    expect((await db.work.findUniqueOrThrow({ where: { id: song.workId } })).displayVersionId).toBe(song.book);

    // One undo brings everything back as it was.
    await agentUndoes(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("moves an \"all plus another\" row when the choice says so, and Undo puts back the tick it lost", async () => {
    const song = await testSong();
    const [extra] = await rows(song, 16, 1, [song.first, song.second, song.other]);
    const before = await snapshot();
    const changesetId = await agentApplies({ action: "promote_variants", variantIds: [song.first, song.second], version: { name: "Later words" }, choices: { [extra]: { move: true, renditions: [] } } });
    const made = await newVersionOf(song, "Later words");
    // The row moves and loses every tick of the old version, the tick on the variant it did not promote too.
    expect(await db.segment.findUniqueOrThrow({ where: { id: extra }, include: { variants: true } })).toMatchObject({ wordsVersionId: made.id, variants: [] });
    await agentUndoes(changesetId);
    const after = await snapshot();
    expect(after).toEqual(before);
    expect((after.ticks as Array<{ variantId: number }>).filter((t) => t.variantId === song.other)).toEqual([expect.objectContaining({ segmentId: extra })]);
    expect((await db.segment.findUniqueOrThrow({ where: { id: extra } })).wordsVersionId).toBe(song.book);
  });

  it("moves 40 invented rows in one changeset; the agent's cap counts the action as one edit", async () => {
    const song = await testSong();
    const segmentIds = await rows(song, 20, 40, [song.first, song.second]);
    const before = await snapshot();
    const edits = await buildActionEdits({ action: "promote_variants", variantIds: [song.first, song.second], version: { name: "Later words" } });
    // The version, its basis, 4 places, then 2 ticks removed and 1 row updated for each of 40 rows.
    expect(edits).toHaveLength(1 + 1 + 4 + 40 * 3);
    const changesets = await db.changeset.count();
    const changesetId = await agentApplies({ action: "promote_variants", variantIds: [song.first, song.second], version: { name: "Later words" } });
    // The preview becomes the applied changeset: one for the whole promotion.
    expect(await db.changeset.count()).toBe(changesets + 1);
    expect(await db.changeset.findUniqueOrThrow({ where: { id: changesetId } })).toMatchObject({ status: "APPLIED" });
    const made = await newVersionOf(song, "Later words");
    expect(await db.segment.count({ where: { id: { in: segmentIds }, wordsVersionId: made.id } })).toBe(40);
    expect(await db.segmentVariant.count()).toBe(0);
    await agentUndoes(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses variants of two versions, two variants on one passage with no choice, and a move without its renditions", async () => {
    const song = await testSong();
    const [missing] = await rows(song, 14, 1, [song.first]);
    const promote = (patch: Partial<Extract<CompoundAction, { action: "promote_variants" }>>) =>
      buildActionEdits({ action: "promote_variants", variantIds: [song.first, song.second], version: { name: "Later words" }, ...patch });
    await expect(promote({ variantIds: [song.first, song.foreign] })).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining("Promote the variants of one version at a time") });
    await expect(promote({ variantIds: [song.second, song.other] })).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining('Variant "second change" and Variant "other change" give Passage "verse 2" different words') });
    await expect(promote({ variantIds: [song.second, song.other], words: { [song.verse2]: "the chosen line" } })).resolves.toBeDefined();
    await expect(promote({ choices: { [missing]: { move: true, renditions: [] } } })).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining('Describe Passage "verse 2"') });
    // A tune version has no words to promote.
    const tune = (await db.version.create({ data: { id: await entity("VERSION"), workId: song.workId, name: "a tune", versionOf: "TUNE" } })).id;
    const tuneVariant = (await db.variant.create({ data: { id: await entity("VARIANT"), versionId: tune, name: "tune change" } })).id;
    await expect(promote({ variantIds: [tuneVariant] })).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining("is a tune version") });
    await expect(promote({ variantIds: [999999] })).rejects.toMatchObject({ code: "not_found" });
  });

  it("previews through the MCP tool with no choices: the plan lists the partial rows, left by default", async () => {
    const song = await testSong();
    const [full] = await rows(song, 14, 1, [song.first, song.second]);
    const [missing] = await rows(song, 15, 1, [song.first]);
    const server = createContentMcpServer(agent);
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0" });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    try {
      const result = (await client.callTool({ name: "preview_action", arguments: { evidence: own, action: "promote_variants", variantIds: [song.first, song.second], version: { name: "Later words" } } })) as { content: Array<{ text: string }>; isError?: boolean };
      const text = result.content[0].text;
      expect(result.isError ?? false).toBe(false);
      expect(text).toContain('PROMOTION: a new words version "Later words", based on version');
      expect(text).toContain("1 row will move to it");
      expect(text).toContain(`- Segment ${full} (1981-03-14 · Test Band · set 1, row 1)`);
      expect(text).toContain(`- Segment ${missing} (1981-03-15 · Test Band · set 1, row 1): leave it. It does not tick Variant "second change". A move needs a rendition for Passage "verse 2" (passage ${song.verse2}).`);
      expect(text).toContain("Apply token: ");
    } finally {
      await client.close();
    }
  });
});
