import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
import { personAppearances, showsByBand, workPlaysAndSummary } from "@/lib/data/counting";
import { placeCounts } from "@/lib/data/places/tree";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { listEntities } from "@/lib/data/entity-lists";
import type { EntityKind } from "@/lib/entity-lists";
import { listShows } from "@/lib/data/shows/list";
import { indexSteps } from "@/lib/data/index-steps";
import { listFilterOf, type ListFilter } from "@/lib/entity-lists";
import { listPaneRows } from "@/lib/data/list-pane";
import { entityGrid } from "@/lib/entity-grid";
import { gridStateOf, shownGridRows } from "@/lib/lists/grid";
import { SHOW_GRID } from "@/lib/shows/index-grid";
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

const dates = async (filter: Parameters<typeof listShows>[3]) => (await listShows("", db, "oldest", filter)).rows.map((row) => row.date);

describe("the admin show list's filters (HSA-404)", () => {
  it("keeps only the shows the public may not see", async () => {
    expect(await dates({ notPublic: true })).toEqual(["1980-01-02", "1980-01-04"]);
  });

  it("keeps only the shows with one status", async () => {
    expect(await dates({ status: "CANCELED" })).toEqual(["1980-01-03"]);
    expect(await dates({ status: "TOOK_PLACE" })).toEqual(["1980-01-01", "1980-01-02"]);
  });

  it("joins the two filters, and the total counts the filtered shows", async () => {
    const list = await listShows("", db, "oldest", { notPublic: true, status: "SPURIOUS" });
    expect(list.rows.map((row) => row.date)).toEqual(["1980-01-04"]);
    expect(list.total).toBe(1);
  });

  it("reads the filters in the list's own queries: no query is added", async () => {
    const counter = queryCounter();
    try {
      await listShows("", counter.client, "oldest", {});
      const plain = counter.count();
      counter.reset();
      await listShows("", counter.client, "oldest", { notPublic: true, status: "TOOK_PLACE" });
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

  const ids = async (filter: Parameters<typeof listShows>[3]) => (await listShows("", db, "oldest", { year: 1981, ...filter })).rows.map((row) => row.id);

  it("\"Words not done\" keeps the shows with a segment whose words are still to do", async () => {
    expect(await ids({ wordsNotDone: true })).toEqual([of1981.notDone]);
  });

  it("\"No source\" keeps the shows with no citation on the show or on any of its parts", async () => {
    expect(await ids({ noSource: true })).toEqual([of1981.done]);
    expect(await ids({ noSource: true, wordsNotDone: true })).toEqual([]);
  });

  it("the grid's chips keep the same shows as these filters (HSA-548)", async () => {
    const { rows } = await listShows("", db);
    const grid = (chips: Record<string, string>) => shownGridRows(rows, gridStateOf(new URLSearchParams({ year: "1981", ...chips }), SHOW_GRID), SHOW_GRID).map((row) => row.id);
    expect(grid({ wordsNotDone: "1" })).toEqual(await ids({ wordsNotDone: true }));
    expect(grid({ noSource: "1" })).toEqual(await ids({ noSource: true }));
    expect(grid({ noSource: "1", wordsNotDone: "1" })).toEqual([]);
  });

  it("gives each row its words documented and its citations, the show's and its parts'", async () => {
    const rows = (await listShows("", db, "oldest", { year: 1981 })).rows;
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
      await listShows("", counter.client, "oldest", { year: 1981 });
      const plain = counter.count();
      counter.reset();
      await listShows("", counter.client, "oldest", { year: 1981, wordsNotDone: true });
      expect(counter.count()).toBe(plain);
      counter.reset();
      await listShows("", counter.client, "oldest", { year: 1981, noSource: true });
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

  type Chips = Parameters<typeof listFilterOf>[0];
  const filter = (chips: Chips = {}): ListFilter => listFilterOf(chips);
  const songs = async (works: ListFilter = filter(), q = "qq", client = db) => listEntities("works", q, "name", "", client, false, works);
  const titles = async (works?: ListFilter) => (await songs(works)).rows.map((row) => row.name);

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

// HSA-541 on invented records, titled "Ww …" and with shows in 1987 or no year: "Played by" keeps a
// song only with a counted play by the band, and First and Last pass over a show with no year.
describe("the song list's band chip and years (HSA-541)", () => {
  const ww = { privateOnly: 0, otherBandLeft: 0, noYearFirst: 0 };

  beforeAll(async () => {
    const setType = await testSetType("541");
    const songKind = await songWorkKind();
    const work = async (title: string) => (await db.work.create({ data: { id: await entity("WORK"), title, workKindId: songKind } })).id;
    ww.privateOnly = await work("Ww Private Only");
    ww.otherBandLeft = await work("Ww Other Band Left");
    ww.noYearFirst = await work("Ww No Year First");
    const band = async (name: string, slug: string) => (await db.band.create({ data: { id: await entity("BAND"), name, slug, isHunterBand: true } })).id;
    const dinos = await band("Invented Dinosaurs", "dinosaurs");
    const solo = await band("Invented Solo", "robert-hunter");

    // Played by the Dinosaurs only at a private show: its Shows count is 0.
    const hidden = await addShow({ slug: "1987-01-10", year: 1987, month: 1, day: 10, bandId: dinos, isPublic: false });
    await addSegment(await addSet(hidden, setType), "a", { workId: ww.privateOnly });

    // One passage, so each play is words documentable. The Dinosaurs' play is marked; the solo play is not.
    const version = (await db.version.create({ data: { id: await entity("VERSION"), workId: ww.otherBandLeft, name: "Book text" } })).id;
    await db.work.update({ where: { id: ww.otherBandLeft }, data: { displayVersionId: version } });
    const passage = (await db.passage.create({ data: { id: await entity("PASSAGE"), workId: ww.otherBandLeft, label: "verse 1" } })).id;
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: version, position: 1, passageId: passage } });
    const dinoShow = await addShow({ slug: "1987-02-10", year: 1987, month: 2, day: 10, bandId: dinos });
    const marked = await addSegment(await addSet(dinoShow, setType), "a", { workId: ww.otherBandLeft });
    await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: marked, position: 1, passageId: passage } });
    const soloShow = await addShow({ slug: "1987-03-10", year: 1987, month: 3, day: 10, bandId: solo });
    await addSegment(await addSet(soloShow, setType), "a", { workId: ww.otherBandLeft });

    // Played first at a show with no year, then in 1987.
    const noYear = await addShow({ slug: "ww-no-year", year: null, month: null, day: null, bandId: solo });
    await addSegment(await addSet(noYear, setType), "a", { workId: ww.noYearFirst });
    const later = await addShow({ slug: "1987-04-10", year: 1987, month: 4, day: 10, bandId: solo });
    await addSegment(await addSet(later, setType), "a", { workId: ww.noYearFirst });
  });

  const rows = (chips: Parameters<typeof listFilterOf>[0] = {}) => listEntities("works", "ww", "name", "", db, false, listFilterOf(chips)).then((list) => list.rows);
  const names = async (chips: Parameters<typeof listFilterOf>[0] = {}) => (await rows(chips)).map((row) => row.name);

  it("\"Played by <band>\" leaves out a song whose only play by the band is not counted, as its Shows count is 0", async () => {
    expect((await rows()).find((row) => row.id === ww.privateOnly)?.shows).toBe(0);
    expect(await names({ group: "dinosaurs" })).toEqual(["Ww Other Band Left"]);
  });

  it("with \"Words not done\" too, counts only the chosen band's segments", async () => {
    expect(await names({ wordsNotDone: "1" })).toEqual(["Ww Other Band Left"]);
    expect(await names({ group: "dinosaurs", wordsNotDone: "1" })).toEqual([]);
    expect(await names({ group: "robert-hunter", wordsNotDone: "1" })).toEqual(["Ww Other Band Left"]);
  });

  it("the grid's chips and search keep the same songs as the list's filters (HSA-548)", async () => {
    const all = await listPaneRows("works", db);
    const spec = entityGrid("works");
    const cases: Array<Record<string, string>> = [{}, { group: "dinosaurs" }, { wordsNotDone: "1" }, { group: "dinosaurs", wordsNotDone: "1" }, { group: "robert-hunter", wordsNotDone: "1" }, { works: "all" }];
    for (const chips of cases) {
      const state = gridStateOf(new URLSearchParams({ q: "ww", ...chips }), spec);
      expect(shownGridRows(all, state, spec).map((row) => row.name)).toEqual(await names(chips as Parameters<typeof listFilterOf>[0]));
    }
  });

  it("reads First and Last from the earliest and latest counted show that has a year", async () => {
    const row = (await rows()).find((one) => one.id === ww.noYearFirst)!;
    expect(row.shows).toBe(2);
    expect([row.song?.first, row.song?.last]).toEqual([1987, 1987]);
  });
});

// HSA-532 on invented records, named "Zz …" and with shows in 1984 to 1986, so the tests above do
// not see them: the people, bands, places and sources lists' columns, their chips, the latest name
// of a place and the fixed number of queries a page.
describe("the people, bands, places and sources lists (HSA-532)", () => {
  const zz = { player: 0, taper: 0, writer: 0, nobody: 0, band: 0, quiet: 0, town: 0, hall: 0, barn: 0, book: 0, tapeList: 0 };

  beforeAll(async () => {
    const withText = async (kind: string, pageText: string | null) => (await db.entity.create({ data: { kind: kind as never, pageText } })).id;
    const person = async (name: string, key: string, pageText: string | null = null) => (await db.person.create({ data: { id: await withText("PERSON", pageText), name, key } })).id;
    zz.player = await person("Zz Player", "zz-player", "A page.");
    zz.taper = await person("Zz Taper", "zz-taper", "A page.");
    zz.writer = await person("Zz Writer", "zz-writer", "A page.");
    zz.nobody = await person("Zz Nobody", "zz-nobody");

    zz.band = (await db.band.create({ data: { id: await withText("BAND", "The band's page."), name: "Zz Band", slug: "zz-band" } })).id;
    zz.quiet = (await db.band.create({ data: { id: await withText("BAND", null), name: "Zz Quiet Band", slug: "zz-quiet-band" } })).id;
    // The player is a member of the band, with no dates: a member at each of its shows.
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), bandId: zz.band, personId: zz.player } });

    const kindOf = async (name: string) => (await db.placeKind.upsert({ where: { name }, update: {}, create: { name } })).id;
    const place = async (names: string[], kind: string, parentId: number | null, pageText: string | null) => {
      const id = (await db.place.create({ data: { id: await withText("PLACE", pageText), placeKindId: await kindOf(kind), parentId } })).id;
      for (const [i, name] of names.entries()) await db.placeName.create({ data: { id: await entity("PLACE_NAME"), placeId: id, name, position: i + 1 } });
      return id;
    };
    zz.town = await place(["Zz Town"], "city", null, "The town's page.");
    // Two names: the latest (the last by position) is the list's name.
    zz.hall = await place(["Zz Old Hall", "Zz New Hall"], "venue", zz.town, null);
    zz.barn = await place(["Zz Barn"], "venue", zz.town, "The barn's page.");

    // Three shows of the band at the hall: 1984, 1986 and one with no known year.
    const shows = [];
    for (const [slug, year] of [["1984-05-01", 1984], ["1986-05-01", 1986], ["zz-no-year", null]] as const) {
      shows.push(await addShow({ slug, year, month: year ? 5 : null, day: year ? 1 : null, bandId: zz.band, placeId: zz.hall }));
    }
    await db.recording.create({ data: { id: await entity("RECORDING"), showId: shows[0], taperId: zz.taper } });
    const work = (await db.work.create({ data: { id: await entity("WORK"), title: "Zz Song", workKindId: await songWorkKind() } })).id;
    const roleId = (await db.creditRole.upsert({ where: { name: "lyrics" }, update: {}, create: { name: "lyrics" } })).id;
    await db.credit.create({ data: { id: await entity("CREDIT"), workId: work, personId: zz.writer, roleId, kind: "AS_CREDITED" } });

    const sourceKind = async (name: string) => (await db.sourceKind.upsert({ where: { name }, update: {}, create: { name } })).id;
    zz.book = (await db.source.create({ data: { id: await entity("SOURCE"), key: "zz-book", title: "Zz Book", sourceKindId: await sourceKind("Book"), dateYear: 1990 } })).id;
    zz.tapeList = (await db.source.create({ data: { id: await entity("SOURCE"), key: "zz-tape-list", title: "Zz Tape List", sourceKindId: await sourceKind("Tape list") } })).id;
    for (const [position, name] of ["Invented Author", "Invented Editor"].entries()) {
      await db.sourceCreator.create({ data: { sourceId: zz.book, position, name, creatorType: "author" } });
    }
    // Two citations use the book: one on a show, one on the band.
    await db.citation.create({ data: { entityId: shows[0], sourceId: zz.book } });
    await db.citation.create({ data: { entityId: zz.band, sourceId: zz.book } });
  });

  const list = (kind: EntityKind, chips: Parameters<typeof listFilterOf>[0] = {}, type = "", q = "zz", client = db) =>
    listEntities(kind, q, "name", type, client, false, listFilterOf(chips));
  const names = async (kind: EntityKind, chips: Parameters<typeof listFilterOf>[0] = {}, type = "") => (await list(kind, chips, type)).rows.map((row) => row.name);

  it("gives each person the roles from the person's links, and Shows, First and Last as the public page counts them", async () => {
    const rows = (await list("people")).rows;
    expect(rows.map((row) => [row.name, row.facts?.roles, row.facts?.pageText])).toEqual([
      ["Zz Nobody", [], false],
      ["Zz Player", ["musician"], true],
      ["Zz Taper", ["taper"], true],
      ["Zz Writer", ["writer"], true],
    ]);
    const player = rows.find((row) => row.id === zz.player)!;
    expect(player.shows).toBe((await personAppearances(db, zz.player)).length);
    expect(player.shows).toBeGreaterThanOrEqual(2);
    // The show with no known year is not the first or the last.
    expect([player.facts?.first, player.facts?.last]).toEqual([1984, 1986]);
  });

  it("the grid's chips and search keep the same records as the lists' filters (HSA-548)", async () => {
    const cases: Array<[EntityKind, Record<string, string>, string]> = [
      ["people", { role: "taper" }, ""],
      ["people", { noPageText: "1" }, ""],
      ["bands", { noPageText: "1" }, ""],
      ["places", {}, ""],
      ["places", { noPageText: "1" }, "all"],
      ["places", {}, "city"],
      ["sources", {}, ""],
      ["sources", { notCited: "1" }, ""],
      ["sources", {}, "book"],
    ];
    for (const [kind, chips, type] of cases) {
      const spec = entityGrid(kind);
      const state = gridStateOf(new URLSearchParams({ q: "zz", ...chips, ...(type ? { type } : {}) }), spec);
      expect(shownGridRows(await listPaneRows(kind, db), state, spec).map((row) => row.name)).toEqual(await names(kind, chips, type));
    }
  });

  it("the role chip and \"No page text\" filter the people", async () => {
    expect(await names("people", { role: "taper" })).toEqual(["Zz Taper"]);
    expect(await names("people", { role: "writer" })).toEqual(["Zz Writer"]);
    expect(await names("people", { role: "musician" })).toEqual(["Zz Player"]);
    expect(await names("people", { noPageText: "1" })).toEqual(["Zz Nobody"]);
    expect(await names("people", { role: "taper", noPageText: "1" })).toEqual([]);
  });

  it("gives each band its Shows, First, Last, Members and page text; \"No page text\" filters the bands", async () => {
    const rows = (await list("bands")).rows;
    const counted = (await showsByBand(db)).find((row) => row.bandId === zz.band)?.total;
    expect(rows.map((row) => [row.name, row.shows, row.facts?.first, row.facts?.last, row.facts?.members, row.facts?.pageText])).toEqual([
      ["Zz Band", counted, 1984, 1986, 1, true],
      ["Zz Quiet Band", 0, null, null, 0, false],
    ]);
    expect(counted).toBe(3);
    expect(await names("bands", { noPageText: "1" })).toEqual(["Zz Quiet Band"]);
  });

  it("shows a place with two names by its latest name, with the places it is inside, its kind and its rolled-up shows", async () => {
    const rows = (await list("places", {}, "all")).rows;
    const counts = await placeCounts(db);
    expect(rows.map((row) => [row.name, row.facts?.inside, row.facts?.kind, row.shows, row.facts?.pageText])).toEqual([
      ["Zz Barn", ["Zz Town"], "venue", 0, true],
      ["Zz New Hall", ["Zz Town"], "venue", counts.get(zz.hall)?.total, false],
      ["Zz Town", [], "city", counts.get(zz.town)?.total, true],
    ]);
    // The older name still finds the place.
    expect((await list("places", {}, "all", "zz old hall")).rows.map((row) => row.name)).toEqual(["Zz New Hall"]);
  });

  it("the kind chip and \"No page text\" filter the places", async () => {
    expect(await names("places", {}, "venue")).toEqual(["Zz Barn", "Zz New Hall"]);
    expect(await names("places", {}, "city")).toEqual(["Zz Town"]);
    expect(await names("places", { noPageText: "1" }, "all")).toEqual(["Zz New Hall"]);
  });

  it("gives each source its kind, creators, date and the citations that use it", async () => {
    const rows = (await list("sources")).rows;
    expect(rows.map((row) => [row.name, row.facts?.kind, row.facts?.creators, row.facts?.date?.text, row.facts?.citations])).toEqual([
      ["Zz Book", "Book", ["Invented Author", "Invented Editor"], "1990", 2],
      ["Zz Tape List", "Tape list", [], undefined, 0],
    ]);
  });

  it("dates a source with no date of its own by the first show it is cited on, and opens the sources by date", async () => {
    const shows = await db.show.findMany({ where: { slug: { in: ["1984-05-01", "1986-05-01"] } }, orderBy: { slug: "desc" }, select: { id: true } });
    const ad = (await db.source.create({ data: { id: await entity("SOURCE"), key: "yy-ad", title: "Yy Ad" } })).id;
    const cites = [];
    for (const show of shows) cites.push(await db.citation.create({ data: { entityId: show.id, sourceId: ad } }));
    try {
      const rows = (await listPaneRows("sources", db)).filter((row) => [ad, zz.book, zz.tapeList].includes(row.id));
      const spec = entityGrid("sources");
      expect(shownGridRows(rows, gridStateOf(new URLSearchParams(), spec), spec).map((row) => [row.name, row.facts?.date?.text ?? null])).toEqual([
        ["Yy Ad", "1984-05-01"],
        ["Zz Book", "1990"],
        ["Zz Tape List", null],
      ]);
    } finally {
      await db.citation.deleteMany({ where: { id: { in: cites.map((cite) => cite.id) } } });
      await db.source.delete({ where: { id: ad } });
    }
  });

  it("the kind chip and \"Not cited yet\" filter the sources", async () => {
    expect(await names("sources", {}, "book")).toEqual(["Zz Book"]);
    expect(await names("sources", {}, "none")).toEqual([]);
    expect(await names("sources", { notCited: "1" })).toEqual(["Zz Tape List"]);
    expect(await names("sources", { notCited: "1" }, "book")).toEqual([]);
  });

  it("reads one page of each list in a fixed number of queries, whatever the page holds", async () => {
    const one: Record<Exclude<EntityKind, "works">, string> = { people: "zz nobody", bands: "zz quiet", places: "zz barn", sources: "zz tape" };
    const counter = queryCounter();
    try {
      for (const kind of ["people", "bands", "places", "sources"] as const) {
        const type = kind === "places" ? "all" : "";
        counter.reset();
        const small = await list(kind, {}, type, one[kind], counter.client);
        const few = counter.count();
        counter.reset();
        const large = await list(kind, {}, type, "zz", counter.client);
        expect(counter.count(), kind).toBe(few);
        expect([small.rows.length, large.rows.length > 1], kind).toEqual([1, true]);
      }
    } finally {
      await counter.client.$disconnect();
    }
  });

  // Hunter is at every listed show (data-model items 127 and 189), lineup entry or not. An invented
  // person with his key, and shows with no lineup entry for him: the list must read his public page's numbers.
  describe("Hunter's row", () => {
    let hunter = 0;
    beforeAll(async () => {
      hunter = (await db.person.create({ data: { id: (await db.entity.create({ data: { kind: "PERSON" } })).id, name: "Zz Hunter", key: HUNTER_KEY, slug: "zz-hunter" } })).id;
      // A show with no band, and a show of a band he is not in: neither has a lineup entry.
      await addShow({ slug: "1985-05-01", year: 1985, month: 5, day: 1 });
      await addShow({ slug: "1985-06-01", year: 1985, month: 6, day: 1, bandId: zz.quiet });
    });

    it("reads Shows, First and Last as his public page does, with shows that have no lineup entry", async () => {
      const row = (await list("people", {}, "", "zz hunter")).rows.find((one) => one.id === hunter)!;
      const page = (await getPublicPersonPage("zz-hunter", db))!;
      // His counted shows, on the counting module's rule: the page's total is their number.
      const counted = await personAppearances(db, hunter);
      expect(counted.length).toBe(page.totalShows);
      // First and Last: the earliest and latest of those shows that have a year (a show with no year may open the page's list).
      const years = (await db.show.findMany({ where: { id: { in: counted.map((one) => one.showId) }, dateYear: { not: null } }, select: { dateYear: true } })).map((one) => one.dateYear!);
      expect(row.shows).toBeGreaterThanOrEqual(2);
      expect([row.shows, row.facts?.first, row.facts?.last]).toEqual([page.totalShows, Math.min(...years), Math.max(...years)]);
      expect(row.facts?.last).toBe(page.last?.date.dateYear);
    });
  });
});
