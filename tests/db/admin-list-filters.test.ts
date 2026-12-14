import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { workPlaysAndSummary } from "@/lib/data/counting";
import { listEntities } from "@/lib/data/entity-lists";
import { listShows } from "@/lib/data/shows/list";
import { indexSteps } from "@/lib/data/index-steps";
import { workFilterOf, type WorkFilter } from "@/lib/entity-lists";
import { query } from "../support/auth-fixtures";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, songWorkKind, testSetType } from "../support/show-builder";

// HSA-404 on invented records: the admin show list's filters for shows that are not public and
// for the show status, and the song editor's previous and next songs in the works list's order.

const db = getPrisma();
const songs = { alpha: 0, beta: 0, gamma: 0 };
const shows = { second: 0, third: 0, fourth: 0 };

beforeAll(async () => {
  await resetDatabase(db);
  await addShow({ slug: "1980-01-01", year: 1980, month: 1, day: 1 });
  shows.second = await addShow({ slug: "1980-01-02", year: 1980, month: 1, day: 2, isPublic: false });
  shows.third = await addShow({ slug: "1980-01-03", year: 1980, month: 1, day: 3, status: "CANCELED" });
  shows.fourth = await addShow({ slug: "1980-01-04", year: 1980, month: 1, day: 4, status: "SPURIOUS", isPublic: false });
  const kind = await songWorkKind();
  const song = async (title: string) => {
    const id = await entity("WORK", false);
    await query(`INSERT INTO works (id, title, "workKindId", "updatedAt") VALUES ($1, $2, $3, now())`, [id, title, kind]);
    return id;
  };
  // Made out of order; a private song is in the admin's list too.
  songs.gamma = await song("Invented Gamma");
  songs.beta = await song("The Invented Beta");
  songs.alpha = await song("Invented Alpha");
});

const dates = async (filter: Parameters<typeof listShows>[4]) => (await listShows("", 1, db, "oldest", filter)).rows.map((row) => row.date);

describe("the admin show list's filters (HSA-404)", () => {
  it("keeps only the shows the public may not see", async () => {
    expect(await dates({ notPublic: true })).toEqual(["1980-01-02", "1980-01-04"]);
  });

  it("keeps only the shows with one status", async () => {
    expect(await dates({ status: "CANCELED" })).toEqual(["1980-01-03"]);
    expect(await dates({ status: "TOOK_PLACE" })).toEqual(["1980-01-01", "1980-01-02"]);
  });

  it("joins the two filters, and the total counts the filtered shows", async () => {
    const list = await listShows("", 1, db, "oldest", { notPublic: true, status: "SPURIOUS" });
    expect(list.rows.map((row) => row.date)).toEqual(["1980-01-04"]);
    expect(list.total).toBe(1);
  });

  it("reads the filters in the list's own queries: no query is added", async () => {
    const counter = queryCounter();
    try {
      await listShows("", 1, counter.client, "oldest", {});
      const plain = counter.count();
      counter.reset();
      await listShows("", 1, counter.client, "oldest", { notPublic: true, status: "TOOK_PLACE" });
      expect(counter.count()).toBe(plain);
    } finally {
      await counter.client.$disconnect();
    }
  });
});

const steps = (path: string, params = "") => indexSteps(path, new URLSearchParams(params), db);

describe("a song's previous and next songs (HSA-404, HSA-516)", () => {
  it("are the songs before and after in the Songs index as it opens, by sort title", async () => {
    expect(await steps(`/admin/works/${songs.beta}`)).toEqual({
      previous: { href: `/admin/works/${songs.alpha}`, label: "Invented Alpha" },
      next: { href: `/admin/works/${songs.gamma}`, label: "Invented Gamma" },
    });
  });

  it("are null at an end of the list", async () => {
    expect((await steps(`/admin/works/${songs.alpha}`)).previous).toBeNull();
    expect((await steps(`/admin/works/${songs.gamma}`)).next).toBeNull();
  });

  it("follow the index the song was opened from, and carry its params on; a lyric page steps to a lyric page", async () => {
    expect(await steps(`/admin/works/${songs.beta}/lyrics`, "sort=name-desc&q=invented&new=1")).toEqual({
      previous: { href: `/admin/works/${songs.gamma}/lyrics?sort=name-desc&q=invented`, label: "Invented Gamma" },
      next: { href: `/admin/works/${songs.alpha}/lyrics?sort=name-desc&q=invented`, label: "Invented Alpha" },
    });
  });

  it("follow the index as it opens when the song is not in the results it was opened from", async () => {
    expect((await steps(`/admin/works/${songs.beta}`, "q=gamma")).next).toEqual({ href: `/admin/works/${songs.gamma}`, label: "Invented Gamma" });
  });
});

describe("a show's previous and next shows (HSA-516)", () => {
  it("step through the filtered Shows index, private shows too, and carry its filters", async () => {
    expect(await steps(`/admin/shows/${shows.second}`, "notPublic=1&sort=newest")).toEqual({
      previous: { href: `/admin/shows/${shows.fourth}?notPublic=1&sort=newest`, label: "Show 1980-01-04" },
      next: null,
    });
    expect((await steps(`/admin/shows/${shows.second}`)).next).toEqual({ href: `/admin/shows/${shows.third}`, label: "Show 1980-01-03" });
  });
});

// HSA-530 on invented records, in 1981 so the tests above do not see them: the "Words not done"
// and "No source" chips, and the row's words documented and number of citations. A citation on
// any part of a show (a segment, a passage it covers) counts for the show.
describe("the Shows index's \"Words not done\" and \"No source\" filters (HSA-530)", () => {
  const of1981 = { notDone: 0, done: 0, noSetlist: 0, deep: 0 };

  beforeAll(async () => {
    const setType = await testSetType("530");
    const workId = await entity("WORK");
    await query(`INSERT INTO works (id, title, "workKindId", "updatedAt") VALUES ($1, 'Invented Lyric', $2, now())`, [workId, await songWorkKind()]);
    const version = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "Book text" } })).id;
    await db.work.update({ where: { id: workId }, data: { displayVersionId: version } });
    const passage = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label: "verse 1" } })).id;
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: version, position: 1, passageId: passage } });
    const contributorId = (await db.person.create({ data: { id: await entity("PERSON"), name: "Invented Taper", key: "invented-taper" } })).id;
    const cite = (entityId: number) => db.citation.create({ data: { entityId, contributorId } });
    /** A show on 1981-02-<day> with one segment of the song; `covered` marks its one passage sung. */
    const songShow = async (day: number, covered: boolean) => {
      const id = await addShow({ slug: `1981-02-0${day}`, year: 1981, month: 2, day });
      const segment = await addSegment(await addSet(id, setType), "a", { workId });
      const portion = covered ? (await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: segment, position: 1, passageId: passage } })).id : null;
      return { id, segment, portion };
    };

    const notDone = await songShow(1, false);
    await cite(notDone.segment);
    of1981.notDone = notDone.id;
    of1981.done = (await songShow(2, true)).id;
    of1981.noSetlist = await addShow({ slug: "1981-02-03", year: 1981, month: 2, day: 3 });
    await cite(of1981.noSetlist);
    await cite(of1981.noSetlist);
    const deep = await songShow(4, true);
    await cite(deep.portion!);
    of1981.deep = deep.id;
  });

  const ids = async (filter: Parameters<typeof listShows>[4]) => (await listShows("", 1, db, "oldest", { year: 1981, ...filter })).rows.map((row) => row.id);

  it("\"Words not done\" keeps the shows with a segment whose words are still to do", async () => {
    expect(await ids({ wordsNotDone: true })).toEqual([of1981.notDone]);
  });

  it("\"No source\" keeps the shows with no citation on the show or on any of its parts", async () => {
    expect(await ids({ noSource: true })).toEqual([of1981.done]);
    expect(await ids({ noSource: true, wordsNotDone: true })).toEqual([]);
  });

  it("gives each row its words documented and its citations, the show's and its parts'", async () => {
    const rows = (await listShows("", 1, db, "oldest", { year: 1981 })).rows;
    expect(rows.map((row) => [row.id, row.words, row.citations])).toEqual([
      [of1981.notDone, { done: 0, of: 1 }, 1],
      [of1981.done, { done: 1, of: 1 }, 0],
      [of1981.noSetlist, { done: 0, of: 0 }, 2],
      [of1981.deep, { done: 1, of: 1 }, 1],
    ]);
  });

  it("reads the two filters in the list's own queries: no query is added", async () => {
    const counter = queryCounter();
    try {
      await listShows("", 1, counter.client, "oldest", { year: 1981 });
      const plain = counter.count();
      counter.reset();
      await listShows("", 1, counter.client, "oldest", { year: 1981, wordsNotDone: true });
      expect(counter.count()).toBe(plain);
      counter.reset();
      await listShows("", 1, counter.client, "oldest", { year: 1981, noSource: true });
      expect(counter.count()).toBe(plain);
    } finally {
      await counter.client.$disconnect();
    }
  });
});

// HSA-531 on invented records, titled "Qq …" and played in 1982 and 1983, so the tests above do not
// see them: the song list's columns, its A to Z order and its four chips.
describe("the song list (HSA-531)", () => {
  const qq = { played: 0, apple: 0, banana: 0, poem: 0 };

  beforeAll(async () => {
    const setType = await testSetType("531");
    const songKind = await songWorkKind();
    const poemKind = (await db.workKind.create({ data: { name: "invented poem" } })).id;
    const work = async (title: string, workKindId = songKind, lyricsGroomed = false) =>
      (await db.work.create({ data: { id: await entity("WORK"), title, workKindId, lyricsGroomed } })).id;
    qq.played = await work("Qq Played", songKind, true);
    qq.apple = await work("The Qq Apple");
    qq.banana = await work("Qq Banana");
    qq.poem = await work("Qq Poem", poemKind);

    // The played song has one passage, so each play is words documentable.
    const version = (await db.version.create({ data: { id: await entity("VERSION"), workId: qq.played, name: "Book text" } })).id;
    await db.work.update({ where: { id: qq.played }, data: { displayVersionId: version } });
    const passage = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId: qq.played, label: "verse 1" } })).id;
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: version, position: 1, passageId: passage } });

    // Played at 9 shows by Comfort: 8 in 1982, one in 1983; the words of 3 are marked. A fragment at a tenth show is no play.
    const band = (await db.band.create({ data: { id: await entity("BAND"), name: "Invented Comfort", slug: "comfort", isHunterBand: true } })).id;
    const dates = [...Array.from({ length: 8 }, (_, i) => [1982, i + 1]), [1983, 1], [1983, 2]];
    for (const [i, [year, month]] of dates.entries()) {
      const show = await addShow({ slug: `${year}-0${month}-15`, year, month, day: 15, bandId: band });
      const segment = await addSegment(await addSet(show, setType), "a", { workId: qq.played, extent: i === 9 ? "FRAGMENT" : "COMPLETE" });
      if (i < 3) await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: segment, position: 1, passageId: passage } });
    }

    // Two citations: one on the song, one on its passage.
    const contributorId = (await db.person.create({ data: { id: await entity("PERSON"), name: "Invented Lister", key: "invented-lister" } })).id;
    await db.citation.create({ data: { entityId: qq.played, contributorId } });
    await db.citation.create({ data: { entityId: passage, contributorId } });
  });

  type Chips = Parameters<typeof workFilterOf>[0];
  const filter = (chips: Chips = {}): WorkFilter => workFilterOf(chips);
  const songs = async (works: WorkFilter = filter(), q = "qq", client = db) => listEntities("works", q, "name", 1, "", client, false, works);
  const titles = async (works?: WorkFilter) => (await songs(works)).rows.map((row) => row.name);

  it("opens on the Hunter songs, A to Z, ignoring a leading article; \"All works\" adds the other kinds", async () => {
    expect(await titles()).toEqual(["The Qq Apple", "Qq Banana", "Qq Played"]);
    expect(await titles(filter({ works: "all" }))).toEqual(["The Qq Apple", "Qq Banana", "Qq Played", "Qq Poem"]);
  });

  it("reads 9 shows for a song played at 9 shows, the same number as its public page", async () => {
    const row = (await songs()).rows.find((one) => one.id === qq.played)!;
    const { summary } = await workPlaysAndSummary(db, qq.played, { anyKind: true });
    expect(summary.timesPlayed).toBe(9);
    expect(row.shows).toBe(9);
  });

  it("gives each song its first and last year, its lyrics mark, its words documented and its citations", async () => {
    const rows = (await songs()).rows;
    expect(rows.map((row) => [row.name, row.song])).toEqual([
      ["The Qq Apple", { first: null, last: null, lyricsGroomed: false, words: { done: 0, of: 0 }, citations: 0 }],
      ["Qq Banana", { first: null, last: null, lyricsGroomed: false, words: { done: 0, of: 0 }, citations: 0 }],
      ["Qq Played", { first: 1982, last: 1983, lyricsGroomed: true, words: { done: 3, of: 9 }, citations: 2 }],
    ]);
  });

  it("\"Played by <band>\" keeps the songs played at a show of the band group", async () => {
    expect(await titles(filter({ group: "comfort" }))).toEqual(["Qq Played"]);
    expect(await titles(filter({ group: "roadhog" }))).toEqual([]);
  });

  it("\"Words not done\" keeps the songs with a play whose words are still to do", async () => {
    expect(await titles(filter({ wordsNotDone: "1" }))).toEqual(["Qq Played"]);
  });

  it("\"Lyrics not groomed\" keeps the songs the curator has not marked", async () => {
    expect(await titles(filter({ notGroomed: "1" }))).toEqual(["The Qq Apple", "Qq Banana"]);
    expect(await titles(filter({ notGroomed: "1", wordsNotDone: "1" }))).toEqual([]);
  });

  it("reads one page in a fixed number of queries, whatever the page holds; the two chips add none", async () => {
    expect((await songs(filter({ works: "all" }), "")).rows.length).toBeGreaterThan(5);
    const counter = queryCounter();
    try {
      await songs(filter({ works: "all" }), "qq played", counter.client);
      const one = counter.count();
      counter.reset();
      await songs(filter({ works: "all" }), "qq", counter.client);
      expect(counter.count()).toBe(one);
      counter.reset();
      await songs(filter({ works: "all", wordsNotDone: "1" }), "qq", counter.client);
      expect(counter.count()).toBe(one);
      counter.reset();
      await songs(filter({ works: "all", notGroomed: "1" }), "qq", counter.client);
      expect(counter.count()).toBe(one);
    } finally {
      await counter.client.$disconnect();
    }
  });

  it("steps from a poem through the list of all works, as the poem is in no list of Hunter songs", async () => {
    expect((await steps(`/admin/works/${qq.poem}`)).previous).toEqual({ href: `/admin/works/${qq.played}?works=all`, label: "Qq Played" });
  });
});
