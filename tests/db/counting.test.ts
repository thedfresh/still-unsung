import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  allWorkSummaries,
  countedIn,
  countedShowIds,
  playIndex,
  showsWithPlays,
  workPlays,
  workSummary,
} from "@/lib/data/counting";
import { filterShows } from "@/lib/data/shows/public-list";
import { showIndex } from "@/lib/data/order";
import { getShowCards } from "@/lib/data/public/cards";
import { getPublicShow } from "@/lib/data/public/show";
import { numberSongs } from "@/lib/data/setlist";
import { buildDetailsRows } from "@/lib/shows/details";
import { buildPerformanceNotes } from "@/lib/shows/performance-notes";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { getPrisma } from "@/lib/db";
import { query } from "../support/auth-fixtures";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, listValue, row, songWorkKind } from "../support/show-builder";

// The counting module (HSA-265, HSA-292) on the hard cases that the agreement fixture does not
// hold: talk, an interview, a recording played on air, a soundcheck set, an unknown
// song, a studio session, a spurious show, a private show, a place tree with a private venue, a
// guest set of another band, and a person who sang. Invented data only.

const db = getPrisma();
const tag = randomBytes(4).toString("hex");

const ids = {
  songA: 0, songB: 0, interview: 0, medley: 0,
  city: 0, venue: 0, hiddenVenue: 0, bandX: 0, bandY: 0, singer: 0,
  main: 0, studio: 0, spurious: 0, atHiddenVenue: 0, privateShow: 0,
  talk: 0, first: 0, interviewSeg: 0, recording: 0, inMedleyB: 0, inMedleyA: 0, unknown: 0, soundcheck: 0, guestSetB: 0,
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
  ids.inMedleyB = await addSegment(first, "ea", { workId: ids.songB });
  ids.inMedleyA = await addSegment(first, "eb", { workId: ids.songA, extent: "PARTIAL" });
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

/** The show page's numbers of a show, by segment: what the page shows. */
async function pageNumbers(slug: string) {
  const show = await getPublicShow(slug, db);
  return numberSongs(show!.sets);
}

describe("the counting marks of each segment", () => {
  it("says which segments are counted plays and which are only heard", async () => {
    const marks = await countedIn(db, [ids.main]);
    for (const id of [ids.first, ids.inMedleyB, ids.inMedleyA, ids.unknown, ids.guestSetB]) expect(marks.get(id), String(id)).toBe("played");
    expect(marks.get(ids.soundcheck)).toBe("soundcheck");
    // Talk, an interview (a kind not ticked) and a recording played on air count nowhere.
    for (const id of [ids.talk, ids.interviewSeg, ids.recording]) expect(marks.has(id), String(id)).toBe(false);
  });
});

describe("show and work counts", () => {
  it("a studio session, a spurious show and a private show count nowhere; a show at a private venue counts for the band", async () => {
    const summaries = await allWorkSummaries(db);
    expect(summaries.get(ids.songA)?.timesPlayed).toBe(1);
    expect(summaries.get(ids.songB)).toMatchObject({ timesPlayed: 2, first: ids.main, last: ids.atHiddenVenue });
    expect(summaries.has(ids.interview)).toBe(false);
    expect(summaries.has(ids.medley)).toBe(false);

    const ruler = await playIndex(db);
    expect([ids.main, ids.studio, ids.spurious, ids.atHiddenVenue, ids.privateShow].map((id) => ruler.places.has(id))).toEqual([true, false, false, true, false]);
  });

  it("a work's summary comes from the same rows as its plays", async () => {
    const summary = await workSummary(db, ids.songB);
    expect(summary).toMatchObject({ timesPlayed: 2, first: ids.main, last: ids.atHiddenVenue, firstHeard: ids.main, heardCount: 0, segmentCount: 3 });
    // The longest gap is the gap of the play that ends it, as `workPlays` gives it.
    const plays = await workPlays(db, ids.songB);
    expect(summary.longestGap).toEqual({ gap: plays[1].gap, fromShowId: plays[0].showId, showId: ids.atHiddenVenue });
  });
});

describe("the hard cases of the review round", () => {
  const show = (month: number, day = 1) => addShow({ slug: `1990-${month}-${day}-${tag}`, year: 1990, month, day });
  const more = {
    gapSong: 0, otherSong: 0, quoted: 0, quotedPrivately: 0, quotedInSoundcheck: 0, quoter: 0, late: 0, early: 0, medley2: 0, hunter: 0,
    noSetlist: 0, talkOnly: 0, fragmentOnly: 0, hunterMissed: 0,
    gapShows: [] as number[], orderShow: 0, lateSeg: 0, earlySeg: 0, partTwo: 0, partOne: 0,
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

    // Song numbers follow the sort key, not the ID: the segment made first has the later key.
    more.orderShow = await show(11);
    const orderSet = await addSet(more.orderShow, mainSet);
    more.lateSeg = await addSegment(orderSet, "m", { workId: more.late });
    more.earlySeg = await addSegment(orderSet, "c", { workId: more.early });
    more.partTwo = await addSegment(orderSet, "xb", { workId: more.otherSong });
    more.partOne = await addSegment(orderSet, "xa", { workId: more.gapSong });
    // Keys "m" and "c" come before "xa" and "xb" only when compared as keys.

    // A private segment and a public one in two more shows.
    const hiddenSet = await addSet(await show(12), mainSet);
    await addSegment(hiddenSet, "a", { workId: more.otherSong, isPublic: false });
    const shownSet = await addSet(await show(12, 2), mainSet);
    await addSegment(shownSet, "a", { workId: more.otherSong });
  });

  it("a gap ignores a show with no setlist, a show with only talk and a show with only a fragment", async () => {
    const ruler = await playIndex(db);
    expect([more.noSetlist, more.talkOnly, more.fragmentOnly].map((id) => ruler.places.has(id))).toEqual([false, false, false]);
    expect(ruler.places.has(more.gapShows[0])).toBe(true);
    const plays = await workPlays(db, more.gapSong);
    expect(plays.filter((one) => more.gapShows.includes(one.showId)).map((one) => one.gap)).toEqual([null, 0, 0]);
  });

  it("a show Hunter missed is public and counts in no stat", async () => {
    expect((await showIndex(db)).get(more.hunterMissed)).toBeDefined();
    expect(await countedShowIds(db)).not.toContain(more.hunterMissed);
    expect(more.gapShows).not.toContain(more.hunterMissed);
    expect((await allWorkSummaries(db)).get(more.gapSong)?.timesPlayed).toBe(4);
  });

  it("a public quote in a counting set is heard; a private quote and a quote in a soundcheck set are not", async () => {
    const heard = async (workId: number) => (await workPlays(db, workId, { includeHeard: true })).map((one) => one.kind);
    expect(await heard(more.quoted)).toEqual(["quote"]);
    expect(await heard(more.quotedPrivately)).toEqual([]);
    expect(await heard(more.quotedInSoundcheck)).toEqual([]);
    expect((await allWorkSummaries(db)).has(more.quoted)).toBe(false);
  });

  it("the show page's numbers follow the sort keys, not the IDs", async () => {
    const numbers = await pageNumbers(`1990-11-1-${tag}`);
    expect(numbers.get(more.earlySeg)).toMatchObject({ number: 1, continued: false });
    expect(numbers.get(more.lateSeg)).toMatchObject({ number: 2, continued: false });
    expect(numbers.get(more.partOne)).toMatchObject({ number: 3, continued: false });
    expect(numbers.get(more.partTwo)).toMatchObject({ number: 4, continued: false });
  });

  it("a private work is in no public count", async () => {
    const privateWork = await entity("WORK", false);
    await row("works", ["id", "title", "slug", "workKindId"], [privateWork, `Hidden ${tag}`, `hidden-${tag}`, await songWorkKind()]);
    const id = await show(12, 3);
    await addSegment(await addSet(id, await listValue("set_types", "name", `set ${tag}`, { displayName: "" })), "a", { workId: privateWork });
    expect((await allWorkSummaries(db)).has(privateWork)).toBe(false);
    expect(await workPlays(db, privateWork, { includeHeard: true })).toEqual([]);
  });
});

// The rule as decided (HSA-292; data-model item 146 as amended): counting follows the extent,
// never the delivery. Each case has its own works and its own 1991 shows.
describe("the counting rule of HSA-292", () => {
  const show = (month: number, over: { status?: string } = {}) => addShow({ slug: `1991-${month}-1-${tag}`, year: 1991, month, day: 1, ...over });
  const rule = {
    absentSong: 0, absentSetSong: 0, keptSong: 0, recited: 0, probable: 0, poem: 0, unknownStatusSong: 0,
    absentShow: 0, absentSegment: 0, absentSetSegment: 0, keptSegment: 0, recitedShow: 0, poemShow: 0, unknownShow: 0, probableShow: 0,
  };

  beforeAll(async () => {
    const song = await songWorkKind();
    const poemKind = await listValue("work_kinds", "name", `poem ${tag}`, { tickedByDefault: false });
    const mainSet = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
    rule.absentSong = await work("Absent Song", song);
    rule.absentSetSong = await work("Absent Set Song", song);
    rule.keptSong = await work("Kept Song", song);
    rule.recited = await work("Recited", song);
    rule.probable = await work("Probable", song);
    rule.poem = await work("Poem", poemKind);
    rule.unknownStatusSong = await work("Unknown Status Song", song);
    const hunter = (await db.person.findFirst({ where: { key: "robert-hunter" }, select: { id: true } }))?.id ?? (await entity("PERSON"));
    if (!(await db.person.findUnique({ where: { id: hunter } }))) await row("people", ["id", "name", "key"], [hunter, `Hunter ${tag}`, "robert-hunter"]);

    // Hunter absent from one segment, and from a whole second set: those stop counting, the rest stays.
    rule.absentShow = await show(1);
    const first = await addSet(rule.absentShow, mainSet, 1);
    rule.keptSegment = await addSegment(first, "a", { workId: rule.keptSong });
    rule.absentSegment = await addSegment(first, "b", { workId: rule.absentSong });
    await row("lineup_entries", ["id", "personId", "segmentId", "absent"], [await entity("LINEUP_ENTRY"), hunter, rule.absentSegment, true]);
    const second = await addSet(rule.absentShow, mainSet, 2);
    rule.absentSetSegment = await addSegment(second, "a", { workId: rule.absentSetSong });
    await row("lineup_entries", ["id", "personId", "setId", "absent"], [await entity("LINEUP_ENTRY"), hunter, second, true]);

    // A song recited whole (spoken, complete) is a play of it.
    rule.recitedShow = await show(2);
    await addSegment(await addSet(rule.recitedShow, mainSet), "a", { workId: rule.recited, delivery: "SPOKEN" });

    // A poem read at a show: its own page counts it; it is not a song play and sets no gap.
    rule.poemShow = await show(3);
    await addSegment(await addSet(rule.poemShow, mainSet), "a", { workId: rule.poem });

    // A show of unknown status never counts.
    rule.unknownShow = await show(4, { status: "UNKNOWN" });
    await addSegment(await addSet(rule.unknownShow, mainSet), "a", { workId: rule.unknownStatusSong });

    // A song only probably played counts.
    rule.probableShow = await show(5);
    const probable = await addSegment(await addSet(rule.probableShow, mainSet), "a", { workId: rule.probable });
    await query(`UPDATE segments SET "playedCertainty" = 'PROBABLE' WHERE id = $1`, [probable]);
  });

  it("Hunter absent from a segment or a set: those segments stop counting; the show and its other songs still count", async () => {
    const marks = await countedIn(db, [rule.absentShow]);
    expect(marks.get(rule.keptSegment)).toBe("played");
    expect(marks.has(rule.absentSegment)).toBe(false);
    expect(marks.has(rule.absentSetSegment)).toBe(false);
    const summaries = await allWorkSummaries(db);
    expect(summaries.get(rule.keptSong)?.timesPlayed).toBe(1);
    expect(summaries.has(rule.absentSong)).toBe(false);
    expect(summaries.has(rule.absentSetSong)).toBe(false);
    const numbers = await pageNumbers(`1991-1-1-${tag}`);
    expect([...numbers.values()].filter((one) => one.number !== null)).toHaveLength(1);
  });

  it("a song recited whole counts; a probable play counts", async () => {
    const summaries = await allWorkSummaries(db);
    expect(summaries.get(rule.recited)?.timesPlayed).toBe(1);
    expect(summaries.get(rule.probable)?.timesPlayed).toBe(1);
    expect((await workPlays(db, rule.probable))[0]?.playedCertainty).toBe("PROBABLE");
  });

  it("a poem's own page counts its reading; it is not a song play and sets no gap", async () => {
    expect((await allWorkSummaries(db)).has(rule.poem)).toBe(false);
    expect(await workPlays(db, rule.poem)).toEqual([]);
    expect((await workPlays(db, rule.poem, { anyKind: true })).map((one) => [one.showId, one.kind])).toEqual([[rule.poemShow, "played"]]);
    expect((await playIndex(db)).places.has(rule.poemShow)).toBe(false);
  });

  it("a show of unknown status never counts", async () => {
    expect(await countedShowIds(db)).not.toContain(rule.unknownShow);
    expect((await allWorkSummaries(db)).has(rule.unknownStatusSong)).toBe(false);
  });
});

// HSA-400 (items 125, 127, 153): every count leaves out a show, a set and a segment that Hunter sat
// out. One public show he missed, and one he played with a set and a song he sat out, in 1996.
describe("every count leaves out every level Hunter sat out", () => {
  const all = { workId: 0, segmentOnly: 0, setOnly: 0, missedShow: 0, playedShow: 0 };
  const noFilter = { all: false, date: null, onDay: null, placeIds: null, workIds: null, who: null, bands: null };

  beforeAll(async () => {
    const song = await songWorkKind();
    const mainSet = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
    const hunter = (await db.person.findFirstOrThrow({ where: { key: "robert-hunter" }, select: { id: true } })).id;
    const absent = (level: "showId" | "setId" | "segmentId", id: number) => entity("LINEUP_ENTRY").then((entryId) => row("lineup_entries", ["id", "personId", level, "absent"], [entryId, hunter, id, true]));
    all.workId = await work("Every Count", song);
    all.segmentOnly = await work("Sat Out Song", song);
    all.setOnly = await work("Sat Out Set Song", song);

    // The show he missed: public, with a setlist, and an absent entry at show level.
    all.missedShow = await addShow({ slug: `1996-3-1-${tag}`, year: 1996, month: 3, day: 1 });
    await addSegment(await addSet(all.missedShow, mainSet), "a", { workId: all.workId });
    await absent("showId", all.missedShow);

    // The show he played: one counted song, one song he sat out, then a set he sat out.
    all.playedShow = await addShow({ slug: `1996-4-1-${tag}`, year: 1996, month: 4, day: 1 });
    const first = await addSet(all.playedShow, mainSet, 1);
    await addSegment(first, "a", { workId: all.workId });
    await absent("segmentId", await addSegment(first, "b", { workId: all.segmentOnly }));
    const second = await addSet(all.playedShow, mainSet, 2);
    await addSegment(second, "a", { workId: all.setOnly });
    await absent("setId", second);
  });

  it("the show list, its year count and its song filter leave them out", async () => {
    const list = await filterShows(db, noFilter);
    const listed = list.shows.map((show) => show.id);
    expect(listed).toContain(all.playedShow);
    expect(listed).not.toContain(all.missedShow);
    expect(list.years.find((one) => one.year === 1996)?.count).toBe(1);
    expect(await countedShowIds(db)).not.toContain(all.missedShow);
    expect((await playIndex(db)).places.has(all.missedShow)).toBe(false);
    expect(await showsWithPlays(db, [all.segmentOnly, all.setOnly])).toEqual([]);
    expect((await filterShows(db, { ...noFilter, workIds: [all.workId] })).shows.map((show) => show.id)).toEqual([all.playedShow]);
  });

  it("every time played, the song list and the show page's marks leave them out", async () => {
    expect((await workPlays(db, all.workId, { includeHeard: true })).map((one) => one.showId)).toEqual([all.playedShow]);
    expect(await workPlays(db, all.segmentOnly, { includeHeard: true })).toEqual([]);
    expect(await workPlays(db, all.setOnly, { includeHeard: true })).toEqual([]);
    const summaries = await allWorkSummaries(db);
    expect(summaries.get(all.workId)?.timesPlayed).toBe(1);
    expect(summaries.has(all.segmentOnly)).toBe(false);
    expect(summaries.has(all.setOnly)).toBe(false);
    expect((await workSummary(db, all.workId)).timesPlayed).toBe(1);
    const marks = await countedIn(db, [all.playedShow, all.missedShow]);
    expect([...marks.values()]).toEqual(["played"]);
  });

  // The page and the counts agree (calculate once): `hunterSatOutIds` uses the counting rule, so
  // a PRIVATE absent entry on a segment greys the row on the page and keeps it out of the counts.
  it("a private absent entry greys the row on the page and keeps it out of the counts", async () => {
    const song = await songWorkKind();
    const mainSet = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
    const hunter = (await db.person.findFirstOrThrow({ where: { key: "robert-hunter" }, select: { id: true } })).id;
    const kept = await work("Private Kept", song);
    const hidden = await work("Private Absent", song);
    const showId = await addShow({ slug: `1997-1-1-${tag}`, year: 1997, month: 1, day: 1 });
    const setId = await addSet(showId, mainSet);
    const keptSegment = await addSegment(setId, "a", { workId: kept });
    const outSegment = await addSegment(setId, "b", { workId: hidden });
    const entryId = await entity("LINEUP_ENTRY", false);
    await row("lineup_entries", ["id", "personId", "segmentId", "absent"], [entryId, hunter, outSegment, true]);

    const page = await getPublicShow(`1997-1-1-${tag}`, db);
    const rows = page?.sets.flatMap((one) => one.segments) ?? [];
    expect(rows.map((one) => [one.id, one.lineup.length, one.hunterSatOut])).toEqual([[keptSegment, 0, false], [outSegment, 0, true]]);
    expect(buildShowSetlist(page?.sets ?? []).sets[0].line.map((entry) => entry.satOut)).toEqual([false, true]);

    expect((await workPlays(db, hidden, { includeHeard: true }))).toEqual([]);
    expect((await allWorkSummaries(db)).has(hidden)).toBe(false);
    expect((await allWorkSummaries(db)).get(kept)?.timesPlayed).toBe(1);
    expect([...(await countedIn(db, [showId])).keys()]).toEqual([keptSegment]);
  });
  // A PRIVATE absent entry on a whole set: the page has no lineup line for it, so each row keeps
  // its own footnote and the Performance notes list the songs. The cards grey them too.
  it("a private absent entry on a set greys its rows, keeps the footnotes and greys the cards", async () => {
    const song = await songWorkKind();
    const mainSet = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
    const hunter = (await db.person.findFirstOrThrow({ where: { key: "robert-hunter" }, select: { id: true } })).id;
    const kept = await work("Set Kept", song);
    const hidden = await work("Set Absent", song);
    const showId = await addShow({ slug: `1997-2-1-${tag}`, year: 1997, month: 2, day: 1 });
    const keptSet = await addSet(showId, mainSet);
    const outSet = await addSet(showId, mainSet);
    const keptSegment = await addSegment(keptSet, "a", { workId: kept });
    await addSegment(outSet, "a", { workId: hidden });
    const entryId = await entity("LINEUP_ENTRY", false);
    await row("lineup_entries", ["id", "personId", "setId", "absent"], [entryId, hunter, outSet, true]);

    const page = await getPublicShow(`1997-2-1-${tag}`, db);
    const sets = page?.sets ?? [];
    expect(sets.map((one) => [one.id, one.lineup.length, one.hunterSatOut])).toEqual([[keptSet, 0, false], [outSet, 0, true]]);
    // No public line says it, so the setlist keeps the screen-reader note and the Complete view keeps the footnote.
    expect(buildShowSetlist(sets).sets.map((one) => [one.satOut, one.absenceSaid])).toEqual([[false, false], [true, false]]);
    const facts = buildDetailsRows(sets, new Map()).map((one) => one.rows.flatMap((item) => item.facts));
    expect(facts).toEqual([[], ["Hunter did not perform on this song."]]);
    expect(buildPerformanceNotes(sets, []).satOut.map((one) => one.title)).toEqual([`Set Absent ${tag}`]);

    expect(await workPlays(db, hidden, { includeHeard: true })).toEqual([]);
    expect([...(await countedIn(db, [showId])).keys()]).toEqual([keptSegment]);

    const [card] = await getShowCards([showId], db);
    expect(card.setlist.sets.flatMap((one) => one.songs.map((one2) => one2.id))).toEqual([keptSegment]);
  });

  // The cards read the same ids, in one query for the whole page (`hunterSatOutIds` takes many
  // shows). A song or set Hunter sat out is not a counted song, so the compact line leaves it out.
  it("a show card leaves out a song and a set Hunter sat out, for a page of shows", async () => {
    const song = await songWorkKind();
    const mainSet = await listValue("set_types", "name", `set ${tag}`, { displayName: "" });
    const hunter = (await db.person.findFirstOrThrow({ where: { key: "robert-hunter" }, select: { id: true } })).id;
    const first = await addShow({ slug: `1997-3-1-${tag}`, year: 1997, month: 3, day: 1 });
    const second = await addShow({ slug: `1997-3-2-${tag}`, year: 1997, month: 3, day: 2 });
    const firstSet = await addSet(first, mainSet);
    const secondSet = await addSet(second, mainSet);
    const plain = await addSegment(firstSet, "a", { workId: await work("Card Plain", song) });
    const segmentOut = await addSegment(firstSet, "b", { workId: await work("Card Segment Out", song) });
    await addSegment(secondSet, "a", { workId: await work("Card Set Out", song) });
    const segmentEntry = await entity("LINEUP_ENTRY", false);
    await row("lineup_entries", ["id", "personId", "segmentId", "absent"], [segmentEntry, hunter, segmentOut, true]);
    const setEntry = await entity("LINEUP_ENTRY", false);
    await row("lineup_entries", ["id", "personId", "setId", "absent"], [setEntry, hunter, secondSet, true]);

    const cards = await getShowCards([first, second], db);
    expect(cards.map((card) => card.setlist.sets.flatMap((one) => one.songs.map((s) => s.id)))).toEqual([[plain], []]);
    expect(cards.map((card) => card.count.songs)).toEqual([1, 0]);
  });
});
