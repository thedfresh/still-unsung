import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  appearancesByPerson,
  rawWorkCounts,
  sangAt,
  showsAtPlaces,
  showsByBand,
  songPerformances,
  songsInShow,
  timesPlayed,
} from "@/lib/data/counting";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { numbersOf } from "../support/counting-helpers";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// The counting views and module (HSA-265) on the hard cases that the agreement fixture does not
// hold: talk, an interview, a recording played on air, a soundcheck set, a container, an unknown
// song, a studio session, a spurious show, a private show, a place tree with a private venue, a
// guest set of another band, and a person who sang. Invented data only.

const db = getPrisma();
const tag = randomBytes(4).toString("hex");

const ids = {
  songA: 0, songB: 0, interview: 0, medley: 0,
  city: 0, venue: 0, hiddenVenue: 0, bandX: 0, bandY: 0, singer: 0,
  main: 0, studio: 0, spurious: 0, atHiddenVenue: 0, privateShow: 0,
  talk: 0, first: 0, interviewSeg: 0, recording: 0, container: 0, inMedleyB: 0, inMedleyA: 0, unknown: 0, soundcheck: 0, guestSetB: 0,
};

async function work(title: string, kindId: number): Promise<number> {
  const id = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [id, `${title} ${tag}`, `${title.toLowerCase()}-${tag}`, kindId]);
  return id;
}

async function place(kindId: number, parentId: number | null, isPublic = true): Promise<number> {
  const id = await entity("PLACE", isPublic);
  await row("places", ["id", "placeKindId", "parentId"], [id, kindId, parentId]);
  return id;
}

async function band(name: string): Promise<number> {
  const id = await entity("BAND");
  await row("bands", ["id", "name", "isHunterBand"], [id, `${name} ${tag}`, false]);
  return id;
}

/** A show in 1985 with one main set holding one segment of the work. */
async function oneSongShow(month: number, workId: number, over: { placeId?: number; bandId?: number; status?: string; isPublic?: boolean }, setType: number) {
  const id = await addShow({ slug: `1985-${month}-${tag}`, year: 1985, month, day: 1, ...over });
  await addSegment(await addSet(id, setType), "a", { workId });
  return id;
}

beforeAll(async () => {
  await resetDatabase(db);
  const song = await songWorkKind();
  const interviewKind = await listValue("work_kinds", "name", `interview ${tag}`, { tickedByDefault: false });
  const mainSet = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
  const soundcheckSet = await listValue("set_types", "name", `soundcheck ${tag}`, { displayName: "Soundcheck", includeInStats: false });
  const studioType = await listValue("show_types", "name", `studio ${tag}`, { includeInStats: false });
  const city = await listValue("place_kinds", "name", "city");
  const hall = await listValue("place_kinds", "name", "hall");

  ids.songA = await work("Song A", song);
  ids.songB = await work("Song B", song);
  ids.interview = await work("Interview", interviewKind);
  ids.medley = await work("Medley", song);
  ids.city = await place(city, null);
  ids.venue = await place(hall, ids.city);
  ids.hiddenVenue = await place(hall, ids.city, false);
  ids.bandX = await band("Band X");
  ids.bandY = await band("Band Y");

  // The main show: every kind of segment, in two main sets around a soundcheck.
  ids.main = await addShow({ slug: `1985-01-01-${tag}`, year: 1985, month: 1, day: 1, placeId: ids.venue, bandId: ids.bandX });
  const first = await addSet(ids.main, mainSet, 1);
  ids.talk = await addSegment(first, "a", { workId: null, delivery: "SPOKEN" });
  ids.first = await addSegment(first, "b", { workId: ids.songA });
  ids.interviewSeg = await addSegment(first, "c", { workId: ids.interview, delivery: "SPOKEN" });
  ids.recording = await addSegment(first, "d", { workId: ids.songB, delivery: "RECORDING_PLAYED" });
  ids.container = await addSegment(first, "e", { workId: ids.medley });
  ids.inMedleyB = await addSegment(first, "a", { workId: ids.songB, parentId: ids.container });
  ids.inMedleyA = await addSegment(first, "b", { workId: ids.songA, parentId: ids.container, extent: "PARTIAL" });
  ids.unknown = await addSegment(first, "f", { workId: null });
  ids.soundcheck = await addSegment(await addSet(ids.main, soundcheckSet, 2), "a", { workId: ids.songA });
  const guestSet = await addSet(ids.main, mainSet, 3);
  await query(`UPDATE sets SET "bandId" = $1 WHERE id = $2`, [ids.bandY, guestSet]);
  ids.guestSetB = await addSegment(guestSet, "a", { workId: ids.songB });

  ids.studio = await oneSongShow(2, ids.songA, { placeId: ids.venue, bandId: ids.bandX }, mainSet);
  await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [studioType, ids.studio]);
  ids.spurious = await oneSongShow(3, ids.songA, { placeId: ids.venue, status: "SPURIOUS" }, mainSet);
  ids.atHiddenVenue = await oneSongShow(4, ids.songB, { placeId: ids.hiddenVenue, bandId: ids.bandX }, mainSet);
  ids.privateShow = await oneSongShow(5, ids.songA, { placeId: ids.venue, isPublic: false }, mainSet);

  // A singer: a guest on the main show, singing lead on the first song.
  const singer = await entity("PERSON");
  await row("people", ["id", "name", "key"], [singer, `Singer ${tag}`, `singer-${tag}`]);
  ids.singer = singer;
  await row("lineup_entries", ["id", "personId", "showId"], [await entity("LINEUP_ENTRY"), singer, ids.main]);
  await query(`INSERT INTO vocal_entries (id, "segmentId", "personId", role, "updatedAt") VALUES ($1, $2, $3, 'LEAD', now())`, [await entity("VOCAL_ENTRY"), ids.first, singer]);
});

describe("segment facts", () => {
  it("says what each segment is", async () => {
    const rows = await db.segmentFact.findMany({ where: { showId: ids.main } });
    const fact = new Map(rows.map((one) => [one.id, one]));
    expect(fact.get(ids.talk)).toMatchObject({ isTalk: true, songLike: false, counted: false });
    expect(fact.get(ids.interviewSeg)).toMatchObject({ isTalk: true, workKindCounts: false, counted: false });
    expect(fact.get(ids.recording)).toMatchObject({ isRecordingPlayed: true, counted: false });
    expect(fact.get(ids.container)).toMatchObject({ isContainer: true, counted: false });
    expect(fact.get(ids.soundcheck)).toMatchObject({ setCounts: false, counted: false, fragment: false });
    expect(fact.get(ids.first)).toMatchObject({ counted: true, visible: true, delivery: "SUNG" });
    expect(fact.get(ids.inMedleyA)).toMatchObject({ counted: true, extent: "PARTIAL" });
    expect(fact.get(ids.unknown)).toMatchObject({ songLike: true, counted: true, workId: null });
  });

  it("numbers the songs in set and tree order: a part inside a container continues its song; an unknown song has its own number", async () => {
    const numbers = await numbersOf(db, ids.main);
    expect(numbers.get(ids.first)).toEqual({ number: 1, continued: false });
    expect(numbers.get(ids.inMedleyB)).toEqual({ number: 2, continued: false });
    expect(numbers.get(ids.inMedleyA)).toEqual({ number: 1, continued: true });
    expect(numbers.get(ids.unknown)).toEqual({ number: 3, continued: false });
    expect(numbers.get(ids.guestSetB)).toEqual({ number: 2, continued: true });
    for (const id of [ids.talk, ids.interviewSeg, ids.recording, ids.container, ids.soundcheck]) expect(numbers.has(id)).toBe(false);
    expect(await songsInShow(db, ids.main)).toEqual({ songs: 3, fragments: [] });
  });
});

describe("show and work counts", () => {
  it("a studio session, a spurious show and a private show count nowhere; a show at a private venue counts for the band", async () => {
    const played = await timesPlayed(db, [ids.songA, ids.songB, ids.interview, ids.medley]);
    expect(played.get(ids.songA)?.plays).toBe(1);
    expect(played.get(ids.songB)).toMatchObject({ plays: 2, firstShowId: ids.main, lastShowId: ids.atHiddenVenue });
    expect(played.has(ids.interview)).toBe(false);
    expect(played.has(ids.medley)).toBe(false);

    const facts = new Map((await db.showGapFact.findMany({ where: { id: { in: [ids.main, ids.studio, ids.spurious, ids.atHiddenVenue, ids.privateShow] } } })).map((one) => [one.id, one]));
    expect([ids.main, ids.studio, ids.spurious, ids.atHiddenVenue, ids.privateShow].map((id) => facts.get(id)?.inGaps)).toEqual([true, false, false, true, false]);
  });

  it("a gap skips the shows that do not count", async () => {
    const plays = await songPerformances(db, ids.songB);
    expect(plays.map((one) => [one.showId, one.gap])).toEqual([[ids.main, null], [ids.atHiddenVenue, 0]]);
  });

  it("shows at a place roll up the tree; a private venue gives its shows to no place", async () => {
    const counts = new Map((await showsAtPlaces(db)).map((one) => [one.placeId, one]));
    expect(counts.get(ids.venue)).toEqual({ placeId: ids.venue, total: 1, direct: 1 });
    expect(counts.get(ids.city)).toEqual({ placeId: ids.city, total: 1, direct: 0 });
    expect(counts.get(ids.hiddenVenue)?.total).toBe(0);
  });

  it("shows by a band: as billed and in sets", async () => {
    const counts = new Map((await showsByBand(db)).map((one) => [one.bandId, one.total]));
    expect(counts.get(ids.bandX)).toBe(2);
    expect(counts.get(ids.bandY)).toBe(1);
  });

  it("a person's appearances and what the person sang", async () => {
    expect(((await appearancesByPerson(db, ids.singer)).get(ids.singer)?.appearances ?? []).map((one) => [one.showId, one.role])).toEqual([[ids.main, "guest"]]);
    expect(await sangAt(db, ids.singer)).toEqual([{ workId: ids.songA, shows: 1, roles: ["lead"] }]);
  });

  it("the admin's raw counts take every show and segment", async () => {
    // The main show (two counted segments and the soundcheck), the studio, spurious and private shows.
    expect(await rawWorkCounts(db, ids.songA)).toEqual({ rawShows: 4, rawSegments: 6 });
  });
});

// The review round of HSA-265: the rules that nothing else would catch if they broke. Each case has
// its own works and its own 1990 shows, with no band and no place, so the cases above do not move.
describe("the hard cases of the review round", () => {
  const show = (month: number, day = 1) => addShow({ slug: `1990-${month}-${day}-${tag}`, year: 1990, month, day });
  const more = {
    gapSong: 0, otherSong: 0, quoted: 0, quotedPrivately: 0, quotedInSoundcheck: 0, quoter: 0, late: 0, early: 0, medley2: 0, hunter: 0,
    noSetlist: 0, talkOnly: 0, fragmentOnly: 0, hunterMissed: 0,
    gapShows: [] as number[], orderShow: 0, lateSeg: 0, earlySeg: 0, partTwo: 0, partOne: 0,
    hiddenParts: 0, shownParts: 0,
  };

  beforeAll(async () => {
    const song = await songWorkKind();
    const mainSet = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
    const soundcheckSet = await listValue("set_types", "name", `soundcheck ${tag}`, { displayName: "Soundcheck", includeInStats: false });
    const play = async (month: number, workId: number) => {
      const id = await show(month);
      await addSegment(await addSet(id, mainSet), "a", { workId });
      return id;
    };
    more.gapSong = await work("Gap Song", song);
    more.otherSong = await work("Other Song", song);
    more.quoted = await work("Quoted", song);
    more.quotedPrivately = await work("Quoted Privately", song);
    more.quotedInSoundcheck = await work("Quoted In Soundcheck", song);
    more.quoter = await work("Quoter", song);
    more.late = await work("Late Key", song);
    more.early = await work("Early Key", song);
    more.medley2 = await work("Medley Two", song);

    // Gaps: three shows between two plays that a gap must ignore, then a Hunter show and a third play.
    more.gapShows.push(await play(1, more.gapSong));
    more.noSetlist = await show(2);
    more.talkOnly = await show(3);
    await addSegment(await addSet(more.talkOnly, mainSet), "a", { workId: null, delivery: "SPOKEN" });
    more.fragmentOnly = await show(4);
    await addSegment(await addSet(more.fragmentOnly, mainSet), "a", { workId: more.otherSong, extent: "FRAGMENT" });
    more.gapShows.push(await play(5, more.gapSong));
    more.hunterMissed = await play(6, more.gapSong);
    const hunter = await entity("PERSON");
    await row("people", ["id", "name", "key"], [hunter, `Hunter ${tag}`, "robert-hunter"]);
    await row("lineup_entries", ["id", "personId", "showId", "absent"], [await entity("LINEUP_ENTRY"), hunter, more.hunterMissed, true]);
    more.gapShows.push(await play(7, more.gapSong));

    // Quotes: public in a counting set (heard); private; from a soundcheck set (neither is heard).
    const quotes = await listValue("reference_kinds", "name", "quotes", { ruleKey: "quotes" });
    const quote = async (month: number, toId: number, over: { isPublic?: boolean; setType?: number }) => {
      const id = await show(month);
      const segment = await addSegment(await addSet(id, over.setType ?? mainSet), "a", { workId: more.quoter });
      await row("references", ["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE", over.isPublic ?? true), segment, toId, quotes]);
    };
    await quote(8, more.quoted, {});
    await quote(9, more.quotedPrivately, { isPublic: false });
    await quote(10, more.quotedInSoundcheck, { setType: soundcheckSet });

    // Song numbers follow the tree path, not the ID: the segment made first has the later key.
    more.orderShow = await show(11);
    const orderSet = await addSet(more.orderShow, mainSet);
    more.lateSeg = await addSegment(orderSet, "m", { workId: more.late });
    more.earlySeg = await addSegment(orderSet, "c", { workId: more.early });
    const container = await addSegment(orderSet, "x", { workId: more.medley2 });
    more.partTwo = await addSegment(orderSet, "b", { workId: more.otherSong, parentId: container });
    more.partOne = await addSegment(orderSet, "a", { workId: more.gapSong, parentId: container });
    // Keys "m" and "c" come before "x" only when compared as keys: the container sorts last.

    // Containers: with only hidden parts the page shows a song; with a shown part it is a container.
    const hiddenSet = await addSet(await show(12), mainSet);
    more.hiddenParts = await addSegment(hiddenSet, "a", { workId: more.medley2 });
    await addSegment(hiddenSet, "a", { workId: more.otherSong, parentId: more.hiddenParts, isPublic: false });
    const shownSet = await addSet(await show(12, 2), mainSet);
    more.shownParts = await addSegment(shownSet, "a", { workId: more.medley2 });
    await addSegment(shownSet, "a", { workId: more.otherSong, parentId: more.shownParts });
  });

  it("a gap ignores a show with no setlist, a show with only talk and a show with only a fragment", async () => {
    const facts = new Map((await db.showGapFact.findMany({ where: { id: { in: [more.noSetlist, more.talkOnly, more.fragmentOnly, more.gapShows[0]] } } })).map((one) => [one.id, one]));
    expect([more.noSetlist, more.talkOnly, more.fragmentOnly].map((id) => facts.get(id)?.inGaps)).toEqual([false, false, false]);
    expect(facts.get(more.gapShows[0])?.inGaps).toBe(true);
    const plays = await songPerformances(db, more.gapSong);
    expect(plays.filter((one) => more.gapShows.includes(one.showId)).map((one) => one.gap)).toEqual([null, 0, 0]);
  });

  it("the three shows still count as shows (light view)", async () => {
    const facts = await db.showCountFact.findMany({ where: { id: { in: [more.noSetlist, more.talkOnly, more.fragmentOnly] } } });
    expect(facts.map((one) => one.countedShow)).toEqual([true, true, true]);
  });

  it("a show Hunter missed is public and counts in no stat", async () => {
    const fact = await db.showCountFact.findUniqueOrThrow({ where: { id: more.hunterMissed } });
    expect(fact).toMatchObject({ visible: true, counts: false, countedShow: false });
    expect(more.gapShows).not.toContain(more.hunterMissed);
    expect((await timesPlayed(db, [more.gapSong])).get(more.gapSong)?.plays).toBe(4);
  });

  it("a public quote in a counting set is heard; a private quote and a quote in a soundcheck set are not", async () => {
    expect(await songPerformances(db, more.quoted, true)).toHaveLength(1);
    expect((await songPerformances(db, more.quoted, true))[0].kind).toBe("quote");
    expect(await songPerformances(db, more.quotedPrivately, true)).toEqual([]);
    expect(await songPerformances(db, more.quotedInSoundcheck, true)).toEqual([]);
    expect((await timesPlayed(db, [more.quoted])).has(more.quoted)).toBe(false);
  });

  it("song numbers follow the sort keys and the tree, not the IDs", async () => {
    const numbers = await numbersOf(db, more.orderShow);
    expect(numbers.get(more.earlySeg)).toEqual({ number: 1, continued: false });
    expect(numbers.get(more.lateSeg)).toEqual({ number: 2, continued: false });
    expect(numbers.get(more.partOne)).toEqual({ number: 3, continued: false });
    expect(numbers.get(more.partTwo)).toEqual({ number: 4, continued: false });
  });

  it("a segment is a container only when it has a public part", async () => {
    const facts = new Map((await db.segmentFact.findMany({ where: { id: { in: [more.hiddenParts, more.shownParts] } } })).map((one) => [one.id, one]));
    expect(facts.get(more.hiddenParts)).toMatchObject({ isContainer: false, counted: true });
    expect(facts.get(more.shownParts)).toMatchObject({ isContainer: true, counted: false });
  });

  it("two segments of one private work are two songs on a public show: neither is continued, so a reader cannot tell they are one work", async () => {
    const privateWork = await entity("WORK", false);
    await row("works", ["id", "title", "slug", "workKindId"], [privateWork, `Hidden Twice ${tag}`, `hidden-twice-${tag}`, await songWorkKind()]);
    const id = await show(12, 4);
    const setId = await addSet(id, await listValue("set_types", "name", `set ${tag}`, { displayName: "" }));
    const one = await addSegment(setId, "a", { workId: privateWork });
    const two = await addSegment(setId, "b", { workId: privateWork });
    const numbers = await numbersOf(db, id);
    expect(numbers.get(one)).toEqual({ number: 1, continued: false });
    expect(numbers.get(two)).toEqual({ number: 2, continued: false });
    expect(await songsInShow(db, id)).toEqual({ songs: 2, fragments: [] });
  });

  it("a private work is in no public count", async () => {
    const privateWork = await entity("WORK", false);
    await row("works", ["id", "title", "slug", "workKindId"], [privateWork, `Hidden ${tag}`, `hidden-${tag}`, await songWorkKind()]);
    const id = await show(12, 3);
    await addSegment(await addSet(id, await listValue("set_types", "name", `set ${tag}`, { displayName: "" })), "a", { workId: privateWork });
    expect((await timesPlayed(db, [privateWork])).size).toBe(0);
    expect(await songPerformances(db, privateWork, true)).toEqual([]);
    expect(await songPerformances(db, privateWork)).toEqual([]);
    expect((await rawWorkCounts(db, privateWork)).rawSegments).toBe(1);
  });
});
