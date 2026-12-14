import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { getPrisma } from "@/lib/db";
import {
  lyricsNotGroomedWhere,
  passageState,
  progressSegments,
  showWordsNotDoneWhere,
  showWordsProgress,
  workWordsNotDoneWhere,
  workWordsProgress,
  wordsDocumented,
  wordsDocumentedWhere,
  wordsProgress,
} from "@/lib/data/progress";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentDetails } from "@/lib/data/public/show-details";
import { songLines } from "@/lib/shows/details-lines";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-529: the words-sung rules (items 190–192). The pure rules on loaded segments and the list
// forms give the same answers. Invented data only.

const db = getPrisma();

/** A song whose display version has three passages. */
async function lyricWork(title: string) {
  const id = (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: await songWorkKind() } })).id;
  const book = (await db.version.create({ data: { id: await entity("VERSION"), workId: id, name: "Book text" } })).id;
  await db.work.update({ where: { id }, data: { displayVersionId: book } });
  const passages: number[] = [];
  for (const [i, label] of ["verse 1", "chorus", "verse 2"].entries()) {
    const passageId = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId: id, label } })).id;
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: book, position: i + 1, passageId } });
    passages.push(passageId);
  }
  return { id, book, passages };
}

async function cover(segmentId: number, passageId: number, position: number, notHeard = false): Promise<void> {
  await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId, position, passageId, notHeard } });
}

let setTypeId: number;
let song: Awaited<ReturnType<typeof lyricWork>>;
let plainWorkId: number;
const show = { id: 0, slug: "1981-03-14", talk: 0, fragment: 0, noPassages: 0, unmarked: 0, marked: 0 };
/** A second show: every segment done, and one whose own words version has no passages. */
const other = { id: 0, done: 0, ownVersion: 0 };

beforeAll(async () => {
  await resetDatabase(db);
  await seedLists(db);
  setTypeId = (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id;
  song = await lyricWork("Invented Song");
  plainWorkId = (await db.work.create({ data: { id: await entity("WORK"), title: "Invented Tune", workKindId: await songWorkKind() } })).id;

  // Talk, a fragment, a song without passages, an unmarked song and a song marked "not heard".
  show.id = await addShow({ slug: show.slug, year: 1981, month: 3, day: 14 });
  const setId = await addSet(show.id, setTypeId);
  show.talk = await addSegment(setId, "a", { workId: null, delivery: "SPOKEN" });
  show.fragment = await addSegment(setId, "b", { workId: song.id, extent: "FRAGMENT" });
  show.noPassages = await addSegment(setId, "c", { workId: plainWorkId });
  show.unmarked = await addSegment(setId, "d", { workId: song.id });
  show.marked = await addSegment(setId, "e", { workId: song.id });
  await cover(show.marked, song.passages[0], 1, true);
  await cover(show.fragment, song.passages[0], 1);

  other.id = await addShow({ slug: "1981-03-15", year: 1981, month: 3, day: 15 });
  const otherSet = await addSet(other.id, setTypeId);
  other.done = await addSegment(otherSet, "a", { workId: song.id });
  await cover(other.done, song.passages[1], 1);
  // Its own words version has no passages: the display version's passages do not stand in for it.
  other.ownVersion = await addSegment(otherSet, "b", { workId: song.id });
  const empty = (await db.version.create({ data: { id: await entity("VERSION"), workId: song.id, name: "Sung words" } })).id;
  await db.segment.update({ where: { id: other.ownVersion }, data: { wordsVersionId: empty } });
});
afterAll(async () => {
  await db.$disconnect();
});

describe("words documented (item 191)", () => {
  it("the pure rule and the list forms agree on talk, a fragment, a song without passages, an unmarked and a marked song: 1 of 2", async () => {
    const ids = [show.talk, show.fragment, show.noPassages, show.unmarked, show.marked];
    const loaded = await progressSegments(db, ids);
    expect(wordsProgress(ids.map((id) => loaded.get(id)!))).toEqual({ done: 1, of: 2 });
    expect(ids.filter((id) => wordsDocumented(loaded.get(id)!))).toEqual([show.marked]);
    expect((await db.segment.findMany({ where: { AND: [wordsDocumentedWhere(), { id: { in: ids } }] }, select: { id: true } })).map((s) => s.id)).toEqual([show.marked]);
    expect(await showWordsProgress(db, [show.id, other.id])).toEqual(new Map([[show.id, { done: 1, of: 2 }], [other.id, { done: 1, of: 1 }]]));
    // The song: the fragment is left out; the marked rows of both shows are done.
    expect(await workWordsProgress(db, [song.id, plainWorkId])).toEqual(new Map([[song.id, { done: 2, of: 3 }], [plainWorkId, { done: 0, of: 0 }]]));
  });

  it("a passage is sung, not heard or not sung (item 190)", async () => {
    const marked = (await progressSegments(db, [show.marked])).get(show.marked)!;
    expect(song.passages.map((passageId) => passageState(marked, { passageId }))).toEqual(["notHeard", "notSung", "notSung"]);
  });

  it("the filters find the shows and the songs with words not done, and the songs not groomed (item 192)", async () => {
    const shows = await db.show.findMany({ where: showWordsNotDoneWhere(), select: { id: true } });
    expect(shows.map((s) => s.id)).toEqual([show.id]);
    const works = await db.work.findMany({ where: { AND: [workWordsNotDoneWhere(), { id: { in: [song.id, plainWorkId] } }] }, select: { id: true } });
    expect(works.map((w) => w.id)).toEqual([song.id]);
    const notGroomed = async () => (await db.work.findMany({ where: { AND: [lyricsNotGroomedWhere(), { id: { in: [song.id, plainWorkId] } }] }, select: { id: true }, orderBy: { id: "asc" } })).map((w) => w.id);
    expect(await notGroomed()).toEqual([song.id, plainWorkId]);
    await db.work.update({ where: { id: song.id }, data: { lyricsGroomed: true } });
    expect(await notGroomed()).toEqual([plainWorkId]);
    await db.work.update({ where: { id: song.id }, data: { lyricsGroomed: false } });
  });

  it("a page of 50 shows reads its N of M in one query, as a page of 2 does", async () => {
    const ids: number[] = [];
    for (let day = 1; day <= 50; day++) {
      const id = await addShow({ slug: `1982-01-${day}`, year: 1982, month: 1 + Math.floor((day - 1) / 28), day: 1 + ((day - 1) % 28) });
      const setId = await addSet(id, setTypeId);
      const done = await addSegment(setId, "a", { workId: song.id });
      await addSegment(setId, "b", { workId: song.id });
      await cover(done, song.passages[0], 1);
      ids.push(id);
    }
    const counter = queryCounter();
    try {
      const page = await showWordsProgress(counter.client, ids);
      expect(counter.count()).toBe(1);
      expect([...page.values()].every((p) => p.done === 1 && p.of === 2)).toBe(true);
      counter.reset();
      await showWordsProgress(counter.client, ids.slice(0, 2));
      expect(counter.count()).toBe(1);
    } finally {
      await counter.client.$disconnect();
    }
  });
});

describe("the public show page", () => {
  it("lists a not-heard passage as sung", async () => {
    const page = (await getPublicShow(show.slug, db))!;
    const details = await getPublicSegmentDetails(page.sets, db);
    expect(songLines(details.get(show.marked)!)).toContainEqual({ label: "Sung", items: ["verse 1"] });
  });
});
