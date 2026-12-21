import { beforeEach, describe, expect, it } from "vitest";
import { listEveryShowCard, listPublicShowIndex, listPublicShows, listShowsForBrowser } from "@/lib/data/public/show-list";
import { parsePeriod, yearPeriod, yearsPeriod } from "@/lib/shows/period";
import { bandCounts, listFilterOf, NO_BROWSER_FILTER, shownIds, withBrowserFilter, yearCounts, type BrowserFilter } from "@/lib/shows/show-filters";
import { filterShows } from "@/lib/data/shows/public-list";
import type { BandGroup } from "@/lib/band-group";
import { getPrisma } from "@/lib/db";
import { getShowCards } from "@/lib/data/public/cards";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { parseShowListQuery, type ShowListQuery } from "@/lib/validation/show-list";
import { countedShowIds } from "@/lib/data/counting";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { query } from "../support/auth-fixtures";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
import { addSet, addSetlist, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";
import { resetDatabase } from "../support/reset-database";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";

const db = getPrisma();

let fixture: ShowListFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ year: 1977 });
});

const list = (query: Partial<ShowListQuery> = {}) => listPublicShows({ ...PLAIN_SHOW_LIST, ...query }, db);
const slugsOf = async (query: Partial<ShowListQuery> = {}) => (await list(query)).cards.map((card) => card.slug);
/** The list's shows as full cards (`getShowCards`): the compact setlist and the count are not on a timeline card. */
const fullCards = (cards: readonly { id: number }[]) => getShowCards(cards.map((card) => card.id), db);
const shows = (...numbers: (1 | 2 | 3 | 4 | 5 | 6 | 7)[]) => numbers.map((n) => fixture.shows[n]);

/**
 * A studio session and an interview in 1977 (slugs end in `suffix`), a public recording on show 3
 * and a private one only on show 2: the facts the More filters switches read.
 */
async function addSwitchShows(suffix: string) {
  const recordingType = await listValue("recording_types", "name", "SBD");
  for (const [name, month] of [["Studio Session", 10], ["Interview", 11]] as const) {
    const id = await addShow({ slug: `1977-${name.toLowerCase().replace(" ", "-")}-${suffix}`, year: 1977, month, day: 2 });
    await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [await listValue("show_types", "name", name, { includeInStats: false }), id]);
  }
  // Spoken word (item 195): every public set a Reading set.
  const reading = await addShow({ slug: `1977-reading-${suffix}`, year: 1977, month: 12, day: 2 });
  await addSet(reading, await listValue("set_types", "name", "Reading", { displayName: "Reading" }));
  const showId = async (n: 2 | 3) => (await db.show.findFirstOrThrow({ where: { slug: fixture.shows[n] } })).id;
  await row("recordings", ["id", "showId", "recordingTypeId"], [await entity("RECORDING"), await showId(3), recordingType]);
  await row("recordings", ["id", "showId", "recordingTypeId"], [await entity("RECORDING", false), await showId(2), recordingType]);
}

describe("the show list", () => {
  it("lists the counted public shows in date order, a year-only date first", async () => {
    const result = await list();
    expect(result.total).toBe(5);
    expect(result.cards.map((card) => card.slug)).toEqual(shows(1, 2, 3, 4, 5));
  });

  it("gives each show its compact setlist: once per run, fragments apart, private titles hidden", async () => {
    const card = (await fullCards((await list()).cards)).find((one) => one.slug === fixture.shows[2]);
    expect(card?.placeName).toBe(fixture.names.hall);
    expect(card?.placeSlug).toBe(fixture.slugs.hall);
    expect(card?.band).toEqual({ name: fixture.names.bandA, slug: fixture.slugs.bandA, isHunterBand: true });
    expect(card?.setlist.sets[0]?.songs.map((song) => [song.title, song.joinsNext])).toEqual([
      [fixture.names.alpha, true],
      [fixture.names.beta, false],
      ["Title not public", false],
    ]);
    expect(card?.setlist.sets[0]?.songs[0]?.href).toBe(`/songs/${fixture.slugs.alpha}`);
    expect(card?.setlist.fragments).toEqual([{ title: fixture.names.gamma, aborted: false }]);
  });

  it("adds the shows that do not count on request, with their status", async () => {
    const result = await list({ all: true });
    expect(result.total).toBe(6);
    expect(result.cards.find((card) => card.slug === fixture.shows[6])?.statusWords).toBe("Canceled");
  });

  it("filters by band group: every band in the group, by the show's own band (design 2.12, Q9a)", async () => {
    const all = { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null } as const;
    const slugsIn = async (groups: BandGroup[]) => {
      const { shows } = await filterShows(db, { ...all, bands: groups });
      return shows.map((show) => show.slug);
    };
    // The fixture's bands have no special slug: Hunter's are Ad Hoc, the other is Guest Appearances.
    expect(await slugsIn(["guest-appearances"])).toEqual(await slugsOf({ band: ["guest-appearances"] }));
    expect(await slugsIn(["guest-appearances"])).toEqual(shows(4));
    expect(await slugsIn(["ad-hoc"])).toEqual(await slugsOf({ band: ["ad-hoc"] }));
    expect(await slugsIn(["ad-hoc"])).toEqual(shows(1, 2, 3, 5));
    expect(await slugsIn(["roadhog", "comfort"])).toEqual([]);
    expect(await slugsIn(["ad-hoc", "guest-appearances"])).toEqual(shows(1, 2, 3, 4, 5));
    // The chips count each group, and the six groups are always listed.
    const chips = (await list()).chips;
    expect(chips.map((chip) => [chip.value, chip.count])).toEqual([
      ["robert-hunter", 0],
      ["roadhog", 0],
      ["comfort", 0],
      ["dinosaurs", 0],
      ["ad-hoc", 4],
      ["guest-appearances", 1],
    ]);
  });

  it("counts a show once, under its own band's group, whatever the bands of its sets (HSA-414)", async () => {
    // Show 2 is billed as band A (Ad Hoc); its only set is by band C (Guest Appearances).
    const guest = await db.band.findFirstOrThrow({ where: { slug: fixture.slugs.bandC } });
    const show = await db.show.findFirstOrThrow({ where: { slug: fixture.shows[2] } });
    await db.set.updateMany({ where: { showId: show.id }, data: { bandId: guest.id } });
    const result = await list();
    expect(result.chips.map((chip) => [chip.value, chip.count])).toEqual([
      ["robert-hunter", 0],
      ["roadhog", 0],
      ["comfort", 0],
      ["dinosaurs", 0],
      ["ad-hoc", 4],
      ["guest-appearances", 1],
    ]);
    expect(result.chips.reduce((sum, chip) => sum + chip.count, 0)).toBe(result.allBands);
    expect(await slugsOf({ band: ["guest-appearances"] })).toEqual(shows(4));
    expect(await slugsOf({ band: ["ad-hoc"] })).toEqual(shows(1, 2, 3, 5));
    const index = await listPublicShowIndex({ band: [] }, db, { cards: true });
    expect(index.chips.reduce((sum, chip) => sum + chip.count, 0)).toBe(index.allBands);
    expect(index.cards.map((card) => card.slug)).toEqual(shows(1, 2, 3, 4, 5));
  });

  it("lists a show with no band under Ad Hoc, as its theme is", async () => {
    await db.show.updateMany({ where: { slug: fixture.shows[4] }, data: { bandId: null } });
    expect(await slugsOf({ band: ["ad-hoc"] })).toEqual(shows(1, 2, 3, 4, 5));
    expect(await slugsOf({ band: ["guest-appearances"] })).toEqual([]);
  });

  it("gives the shows index each year with its count, matching the year page, for a chosen group", async () => {
    const all = await listPublicShowIndex({ band: [] }, db);
    expect(all.years).toEqual([{ year: 1977, count: 5 }]);
    expect(all.total).toBe(5);
    expect(all.datedTotal).toBe(5);
    const guests = await listPublicShowIndex({ band: ["guest-appearances"] }, db);
    expect(guests.years).toEqual([{ year: 1977, count: 1 }]);
    expect(guests.years[0]?.count).toBe((await list({ date: "1977", band: ["guest-appearances"] })).total);
    expect((await listPublicShowIndex({ band: ["roadhog"] }, db)).years).toEqual([]);
  });

  it("counts an undated show in the total but not in the dated total the year bars add up to", async () => {
    await addShow({ slug: `undated-${fixture.tag}`, year: null });
    const index = await listPublicShowIndex({ band: [] }, db);
    expect(index.total).toBe(6);
    expect(index.datedTotal).toBe(5);
    expect(index.years).toEqual([{ year: 1977, count: 5 }]);
  });

  it("filters by date, month, year, range and day of the year (A2.3, A2.7)", async () => {
    expect(await slugsOf({ date: "1977" })).toEqual(shows(1, 2, 3, 4, 5));
    expect(await slugsOf({ date: "1977-05" })).toEqual(shows(3, 4));
    expect(await slugsOf({ date: "1977-03-01" })).toEqual(shows(2));
    expect(await slugsOf({ date: "1977-03--1977-05" })).toEqual(shows(2, 3, 4));
    expect(await slugsOf({ date: "1978" })).toEqual([]);
    expect(await slugsOf({ date: "1977-99" })).toEqual([]);
    expect(await slugsOf({ on: fixture.on })).toEqual(shows(3));
  });

  it("filters by place, with every place inside it (A2.4)", async () => {
    const result = await list({ place: fixture.names.testville });
    expect(result.cards.map((card) => card.slug)).toEqual(shows(2, 4, 5));
    expect(result.matches).toEqual([{ kind: "place", name: fixture.names.testville, href: `/places/testville-${fixture.tag}` }]);
    expect(await slugsOf({ place: `club ${fixture.tag}` })).toEqual(shows(3));
  });

  it("filters by band or person, as a member or a guest (A2.5)", async () => {
    expect(await slugsOf({ who: fixture.names.jane })).toEqual(shows(2, 5));
    expect(await slugsOf({ who: fixture.names.jane, all: true })).toEqual(shows(2, 5, 6));
    expect(await slugsOf({ who: fixture.names.gus })).toEqual(shows(4));
    expect(await slugsOf({ who: `homeband ${fixture.tag}` })).toEqual(shows(2, 5));
    const none = await list({ who: "nobody at all by this name" });
    expect(none.total).toBe(0);
    expect(none.unmatched).toEqual(["who"]);
  });

  it("filters by song, by title or shown other name; a fragment is not a play (A2.6)", async () => {
    expect(await slugsOf({ song: fixture.names.alpha })).toEqual(shows(2, 4));
    const byName = await list({ song: fixture.names.otherAlpha });
    expect(byName.cards.map((card) => card.slug)).toEqual(shows(2, 4));
    expect(byName.matches).toEqual([{ kind: "song", name: fixture.names.alpha, href: `/songs/${fixture.slugs.alpha}` }]);
    expect(await slugsOf({ song: fixture.names.gamma })).toEqual([]);
    expect((await list({ song: "no song by this name" })).unmatched).toEqual(["song"]);
  });

  it("finds a song played only at a studio session in a song search, and leaves it out of the song total", async () => {
    const title = `Studio Only ${fixture.names.alpha}`;
    const id = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId", "otherNames", "shownOtherNames", "matchSpellings"], [id, title, `studio-only-${id}`, await songWorkKind(), [], [], []]);
    const studioSet = await listValue("set_types", "name", "Studio session (test)", { displayName: "", includeInStats: false });
    const showId = await addShow({ slug: "1977-studio-only-test", year: 1977, month: 10, day: 2 });
    const type = await listValue("show_types", "name", "Studio Session", { includeInStats: false });
    await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [type, showId]);
    await addSetlist(showId, studioSet, [{ workId: id }]);
    const all = await listPublicSongs(parseQuery(songListParamsSchema, {}), db);
    const found = all.rows.find((song) => song.title === title);
    expect(found).toMatchObject({ plays: 0, heardOnly: ["studio session"], first: { slug: "1977-studio-only-test" }, last: { slug: "1977-studio-only-test" } });
    expect(all.total).toBe(all.rows.filter((song) => song.plays > 0).length);
    // The total leaves out the studio song and the songs only heard (HSA-581), and nothing else.
    expect(all.rows.filter((song) => song.plays === 0).every((song) => song.heardOnly.length > 0)).toBe(true);
  });

  it("lists a studio session and an interview, marked by type, and counts neither (item 189)", async () => {
    const alpha = (await db.work.findFirstOrThrow({ where: { slug: fixture.slugs.alpha } })).id;
    const before = await getPublicWorkPerformances(alpha, db);
    const studioSet = await listValue("set_types", "name", "Studio session (test)", { displayName: "", includeInStats: false });
    const kinds: [string, number][] = [];
    for (const [name, month] of [["Studio Session", 10], ["Interview", 11]] as const) {
      const id = await addShow({ slug: `1977-${name.toLowerCase().replace(" ", "-")}-test`, year: 1977, month, day: 2 });
      const type = await listValue("show_types", "name", name, { includeInStats: false });
      await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [type, id]);
      await addSetlist(id, studioSet, [{ workId: alpha }]);
      kinds.push([name, id]);
    }
    const result = await list();
    expect(result.total).toBe(7);
    const kindOf = (slug: string) => result.cards.find((card) => card.slug === slug)?.kind;
    expect(kindOf("1977-studio-session-test")).toBe("Studio Session");
    expect(kindOf("1977-interview-test")).toBe("Interview");
    expect(kindOf(fixture.shows[2])).toBeNull();
    // The card of a show that does not count lists its song, with no count (HSA-522).
    const full = await fullCards(result.cards);
    const cardOf = (slug: string) => full.find((card) => card.slug === slug)!;
    for (const slug of ["1977-studio-session-test", "1977-interview-test"]) {
      expect(cardOf(slug).counted).toBe(false);
      expect(cardOf(slug).setlist.sets.flatMap((set) => set.songs.map((song) => song.title))).toEqual([fixture.names.alpha]);
      expect(cardOf(slug).count.songs).toBe(0);
    }
    expect(cardOf(fixture.shows[2]).counted).toBe(true);
    // The song filter finds the play in the studio set; the counted shows do not change.
    expect(await slugsOf({ song: fixture.names.alpha })).toEqual([...shows(2, 4), "1977-studio-session-test", "1977-interview-test"]);
    const counted = new Set(await countedShowIds(db));
    for (const [, id] of kinds) expect(counted.has(id)).toBe(false);
    // The song page lists both rows, named by the show type, and counts neither.
    const after = await getPublicWorkPerformances(alpha, db);
    expect(after.total).toBe(before.total);
    const kindAt = (slug: string) => after.rows.find((row) => row.show.slug === slug)?.kind;
    expect(kindAt("1977-studio-session-test")).toBe("studio session");
    expect(kindAt("1977-interview-test")).toBe("interview");
    expect(after.rows.find((row) => row.show.slug === "1977-studio-session-test")?.gap).toBeNull();
    // A canceled show is still left out of the default list.
    expect(result.cards.some((card) => card.slug === fixture.shows[6])).toBe(false);
  });

  it("filters by kind of show, a recording and a known setlist (HSA-584, HSA-593)", async () => {
    await addSwitchShows("switch");

    const every = [...shows(1, 2, 3, 4, 5), "1977-studio-session-switch", "1977-interview-switch", "1977-reading-switch"];
    expect(await slugsOf()).toEqual(every);
    // Kind of show (HSA-593): a show lists when it is of a ticked kind; a concert is of no other kind.
    expect(await slugsOf({ kind: ["concerts", "interviews", "spoken"] })).toEqual(every.filter((slug) => slug !== "1977-studio-session-switch"));
    expect(await slugsOf({ kind: ["concerts", "studio", "spoken"] })).toEqual(every.filter((slug) => slug !== "1977-interview-switch"));
    expect(await slugsOf({ kind: ["concerts"] })).toEqual(shows(1, 2, 3, 4, 5));
    expect(await slugsOf({ kind: ["spoken"] })).toEqual(["1977-reading-switch"]);
    expect(await slugsOf({ kind: ["interviews", "spoken"] })).toEqual(["1977-interview-switch", "1977-reading-switch"]);
    expect(await slugsOf({ rec: true })).toEqual(shows(3));
    // A known setlist is a public segment: show 1 has none, nor do the two new shows; a fragment counts (show 5).
    expect(await slugsOf({ setlist: true })).toEqual(shows(2, 3, 4, 5));
    expect(await slugsOf({ setlist: true, rec: true, band: [] })).toEqual(shows(3));
    // The year bars follow the switches but not the date; the span holds every listed show.
    const ranged = await list({ date: "1977--1977", rec: true });
    expect(ranged.years).toEqual([{ year: 1977, count: 1 }]);
    expect(ranged.span).toEqual({ first: 1977, last: 1977 });
  });

  it("filters in the browser exactly as the server does: the same shows, year counts and band counts (HSA-591)", async () => {
    await addSwitchShows("browser");

    const browser = await listShowsForBrowser(PLAIN_SHOW_LIST, db);
    const none: BrowserFilter = NO_BROWSER_FILTER;
    const mixes: BrowserFilter[] = [
      none,
      { ...none, kinds: ["concerts", "interviews", "spoken"] },
      { ...none, kinds: ["concerts"] },
      { ...none, kinds: ["spoken"] },
      { ...none, kinds: ["studio", "interviews"] },
      { ...none, kinds: ["concerts", "studio", "interviews", "spoken"] },
      { ...none, rec: true },
      { ...none, setlist: true },
      { ...none, setlist: true, kinds: ["concerts", "spoken"] },
      { ...none, dates: yearPeriod(1977) },
      { ...none, dates: yearsPeriod(1980, 1990) },
      { ...none, bands: ["robert-hunter"] },
      { ...none, bands: ["robert-hunter", "ad-hoc"], rec: true },
      { ...none, bands: ["ad-hoc"], setlist: true, dates: yearPeriod(1977) },
      // A month, a day and ranges of them (HSA-631): a show dated only 1977 is in none of them.
      { ...none, dates: parsePeriod("1977-05") },
      { ...none, dates: parsePeriod("1977-05-20") },
      { ...none, dates: parsePeriod("1977-03--1977-05") },
      { ...none, dates: parsePeriod("1977-03-02--1977-07"), setlist: true },
    ];
    for (const filter of mixes) {
      const server = await listPublicShows(withBrowserFilter(PLAIN_SHOW_LIST, filter), db);
      const shown = shownIds(browser.flags, filter);
      expect(browser.rows.filter((row) => shown.has(row.id)).map((row) => row.id), JSON.stringify(filter)).toEqual(server.cards.map((card) => card.id));
      expect(yearCounts(browser.flags, filter), JSON.stringify(filter)).toEqual(server.years);
      expect(bandCounts(browser.flags, filter), JSON.stringify(filter)).toEqual(server.chips);
    }
  });

  it("shows at each date address of the one list exactly the shows the server lists for that date (HSA-631)", async () => {
    await addSwitchShows("year");
    const page = await listEveryShowCard(db);
    const all = await list();
    expect(page.cards.map((card) => card.id)).toEqual(all.cards.map((card) => card.id));
    for (const path of ["/shows/1977", "/shows/1977-05", "/shows/1977-05-20", "/shows/1976-1978", "/shows/1977-03--1977-05", "/shows/1978"]) {
      for (const search of ["", "setlist=1", "band=ad-hoc"]) {
        const params = Object.fromEntries(new URLSearchParams(search));
        const filter = listFilterOf(path, parseShowListQuery(params));
        const server = await list(withBrowserFilter(PLAIN_SHOW_LIST, filter));
        const shown = shownIds(page.flags, filter);
        expect(page.cards.filter((card) => shown.has(card.id)).map((card) => card.id), `${path}?${search}`).toEqual(server.cards.map((card) => card.id));
      }
    }
  });
});

