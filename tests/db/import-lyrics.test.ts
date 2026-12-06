import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getLyricsEditData } from "@/lib/data/lyrics/editor";
import { getLyricsData } from "@/lib/data/lyrics/read";
import { parseLyricsFile } from "../../scripts/import-legacy/lyrics-file";
import { fixtureImport } from "../support/fixture-import";

// HSA-396: the whole legacy import with a small invented lyrics file. One old work is matched and
// one work is made; the matched work has two versions, a repeated place and notes. Invented only.
const run = fixtureImport();
const prisma = run.prisma;

const LYRICS = parseLyricsFile({
  sources: [
    { key: "test-lyric-book", title: "Test Lyric Book", year: 1990, zoteroKey: "ZLYRIC1" },
    { key: "test-second-book", title: "Test Second Book", year: 2005 },
  ],
  works: [
    {
      work: { legacyId: "songs:1" },
      passages: [
        { label: "verse 1", role: "VERSE" },
        { label: "chorus", role: "CHORUS", note: "Invented passage note." },
        { label: "verse 2", role: "VERSE" },
      ],
      versions: [
        {
          name: "first book words",
          source: "test-lyric-book",
          page: "p. 12",
          default: false,
          reviewed: false,
          places: [
            { passage: "verse 1", wording: "invented first line" },
            { passage: "chorus", wording: "invented chorus line" },
          ],
        },
        {
          name: "second book words",
          source: "test-second-book",
          page: "p. 40",
          default: true,
          reviewed: true,
          places: [
            { passage: "verse 1", wording: "invented first line, revised" },
            { passage: "chorus", wording: "invented chorus line" },
            { passage: "verse 2", wording: "invented second verse" },
            { passage: "chorus", wording: null, note: "Invented place note." },
          ],
          note: "Invented version note.",
        },
      ],
      note: "Invented work note.",
    },
    {
      work: { new: { title: "Invented Book Song", credits: [{ person: "Robert Hunter", role: "words" }, { person: "Test Author", role: "music" }], note: "Invented new-work note." } },
      passages: [{ label: "verse 1", role: "VERSE" }],
      versions: [{ name: "book words", source: "test-lyric-book", default: true, reviewed: false, places: [{ passage: "verse 1", wording: "invented only line" }] }],
    },
  ],
});

beforeAll(async () => {
  await run.run({ lyrics: LYRICS });
}, 60_000);

afterAll(() => run.end());

const workOf = async (legacyId: string) => (await prisma.work.findFirstOrThrow({ where: { legacyId }, select: { id: true } })).id;
const notesOn = async (entityId: number) =>
  (await prisma.noteAttachment.findMany({ where: { entityId }, orderBy: { noteId: "asc" }, select: { note: { select: { body: true, isPublic: true } } } }))
    .map(({ note }) => note)
    .filter((note) => note.body.startsWith("Invented"));

describe("legacy import: lyric texts from the private file (HSA-396)", () => {
  it("makes each book a source", async () => {
    const sources = await prisma.source.findMany({ where: { key: { in: ["test-lyric-book", "test-second-book"] } }, orderBy: { key: "asc" }, select: { key: true, title: true, dateYear: true, zoteroKey: true, sourceKind: { select: { name: true } } } });
    expect(sources).toEqual([
      { key: "test-lyric-book", title: "Test Lyric Book", dateYear: 1990, zoteroKey: "ZLYRIC1", sourceKind: { name: "book" } },
      { key: "test-second-book", title: "Test Second Book", dateYear: 2005, zoteroKey: null, sourceKind: { name: "book" } },
    ]);
  });

  it("gives the matched work its passages, two book versions with the default shown, and the places in order", async () => {
    const workId = await workOf("songs:1");
    const work = await prisma.work.findUniqueOrThrow({
      where: { id: workId },
      select: {
        displayVersion: { select: { name: true } },
        passages: { orderBy: { id: "asc" }, select: { label: true, role: true, kind: true } },
        versions: {
          orderBy: { id: "asc" },
          select: {
            name: true, versionOf: true, wordsFrom: true, wordsPlace: true, wordingReviewed: true, wordingPublic: true,
            wordsSource: { select: { key: true } },
            passages: { orderBy: { position: "asc" }, select: { position: true, startsStanza: true, wording: true, passage: { select: { label: true } } } },
          },
        },
      },
    });
    expect(work.displayVersion?.name).toBe("second book words");
    expect(work.passages).toEqual([
      { label: "verse 1", role: "VERSE", kind: "FIXED" },
      { label: "chorus", role: "CHORUS", kind: "FIXED" },
      { label: "verse 2", role: "VERSE", kind: "FIXED" },
    ]);
    const [first, second] = work.versions;
    expect(first).toMatchObject({ name: "first book words", versionOf: "WORDS", wordsFrom: "BOOK", wordsPlace: "p. 12", wordingReviewed: false, wordingPublic: false, wordsSource: { key: "test-lyric-book" } });
    expect(second).toMatchObject({ name: "second book words", wordsPlace: "p. 40", wordingReviewed: true, wordingPublic: false, wordsSource: { key: "test-second-book" } });
    // The fourth place repeats the chorus: the same passage, no wording of its own.
    expect(second.passages.map((place) => [place.position, place.passage.label, place.wording, place.startsStanza])).toEqual([
      [1, "verse 1", "invented first line, revised", true],
      [2, "chorus", "invented chorus line", true],
      [3, "verse 2", "invented second verse", true],
      [4, "chorus", null, true],
    ]);
  });

  it("makes the new work with its credits, matched to people the archive has", async () => {
    const work = await prisma.work.findFirstOrThrow({
      where: { title: "Invented Book Song" },
      select: { workKind: { select: { name: true } }, displayVersion: { select: { name: true } }, credits: { orderBy: { id: "asc" }, select: { role: { select: { name: true } }, person: { select: { name: true, key: true } } } } },
    });
    expect(work.workKind.name).toBe("song");
    expect(work.displayVersion?.name).toBe("book words");
    expect(work.credits).toEqual([
      { role: { name: "words" }, person: { name: "Robert Hunter", key: "robert-hunter" } },
      { role: { name: "music" }, person: expect.objectContaining({ name: "Test Author" }) },
    ]);
    expect(await prisma.person.count({ where: { name: "Test Author" } })).toBe(1);
  });

  it("puts each note, private, on its work, version or passage; a place's note on its version", async () => {
    const workId = await workOf("songs:1");
    const version = await prisma.version.findFirstOrThrow({ where: { workId, name: "second book words" }, select: { id: true } });
    const chorus = await prisma.passage.findFirstOrThrow({ where: { workId, label: "chorus" }, select: { id: true } });
    expect(await notesOn(workId)).toEqual([{ body: "Invented work note.", isPublic: false }]);
    expect(await notesOn(version.id)).toEqual([
      { body: "Invented version note.", isPublic: false },
      { body: "Invented place note.", isPublic: false },
    ]);
    expect(await notesOn(chorus.id)).toEqual([{ body: "Invented passage note.", isPublic: false }]);
    expect(await notesOn(await workOf("lyrics-file:works:2"))).toEqual([{ body: "Invented new-work note.", isPublic: false }]);
  });

  it("breaks no lyric rule, and reports the counts without a wording", async () => {
    const json = JSON.parse(await run.output("report.json")) as { rules: Array<{ rule: number; breaks: string[] | null }> };
    // Rule 18 (a display version of its own work), 27 (words from a book that is named) and 28 to 35.
    for (const rule of [18, 27, 28, 30, 31, 34]) expect(json.rules.find((row) => row.rule === rule)?.breaks).toEqual([]);
    const report = await run.output("report.md");
    for (const line of ["Works matched: 1", "Works created: 1", "Versions: 3", "Passages: 4", "Places: 7"]) expect(report).toContain(line);
    expect(report).not.toContain("invented first line");
  });

  it("shows the imported work on the lyric page and in the agent's get_lyrics", async () => {
    const workId = await workOf("songs:1");
    const lyrics = await getLyricsData(workId, prisma);
    const shown = lyrics?.versions.find((version) => version.id === lyrics.work.displayVersionId);
    expect(shown).toMatchObject({ name: "second book words", wordsFrom: "BOOK", wordsPlace: "p. 40", wordsSource: expect.objectContaining({ title: "Test Second Book" }) });
    expect(shown?.places.map((place) => [place.position, place.passage, place.wording])).toEqual([
      [1, "verse 1", "invented first line, revised"],
      [2, "chorus", "invented chorus line"],
      [3, "verse 2", "invented second verse"],
      [4, "chorus", null],
    ]);
    const page = await getLyricsEditData(workId, prisma);
    expect(page?.displayVersionId).toBe(shown?.id);
    expect(page?.versions.map((version) => [version.name, version.wordsFrom, version.wordsSource?.label, version.wordsPlace, version.wordingReviewed, version.places.length])).toEqual([
      ["first book words", "BOOK", "Test Lyric Book", "p. 12", false, 2],
      ["second book words", "BOOK", "Test Second Book", "p. 40", true, 4],
    ]);
    expect(page?.passages.map((passage) => [passage.label, passage.role])).toEqual([["verse 1", "VERSE"], ["chorus", "CHORUS"], ["verse 2", "VERSE"]]);
  });
});
