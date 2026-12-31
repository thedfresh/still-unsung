import { randomBytes } from "node:crypto";
import { createElement } from "react";
import { prerender } from "react-dom/static";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TimelineCard } from "@/components/ui/show/timeline-card";
import { getTimelineCards } from "@/lib/data/cards";
import { cardLineupSql } from "@/lib/data/cards/queries";
import { atUncountedShowWhere, performedAtListedShowWhere, playedOrHeardWhere } from "@/lib/data/counting";
import { getShowCards } from "@/lib/data/public/cards";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentQuotes } from "@/lib/data/public/show-details";
import { getPrisma } from "@/lib/db";
import { quoteNote } from "@/lib/data/wording";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import { query } from "../support/auth-fixtures";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { addNote, addSegment, addSet, addShow, entity, listValue, row, songWorkKind, testSetType } from "../support/show-builder";

/**
 * The timeline cards (HSA-601): the lean reader's card draws the show page's own Complete view
 * lines, on invented shows with every hard case of the setlist line. Synthetic data only.
 */
const db = getPrisma();
const tag = randomBytes(3).toString("hex");
const names = {
  singer: `Jane Invented ${tag}`,
  noteWords: `He said "not tonight" and played on ${tag}`,
  secretNote: `PRIVATE-NOTE-${tag}`,
  secretSinger: `PRIVATE-SINGER-${tag}`,
  secretWork: `PRIVATE-WORK-${tag}`,
  secretSet: `PRIVATE-SET-SONG-${tag}`,
  secretShow: `private-show-${tag}`,
};
let ids: number[] = [];
let slugs: string[] = [];

async function work(title: string, slug: string | null, isPublic = true): Promise<number> {
  const id = await entity("WORK", isPublic);
  await row("works", ["id", "title", "slug", "workKindId"], [id, title, slug, await songWorkKind()]);
  return id;
}

async function person(name: string, key: string): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM people WHERE key = $1`, [key]);
  if (found[0]) return found[0].id;
  const id = await entity("PERSON");
  await row("people", ["id", "name", "key"], [id, name, key]);
  return id;
}

async function band(name: string): Promise<number> {
  const id = await entity("BAND");
  await row("bands", ["id", "name", "slug"], [id, name, name.toLowerCase().replace(/\W+/g, "-")]);
  return id;
}

/** Hunter sat out a set or a segment: an absent lineup row. */
async function satOut(column: "setId" | "segmentId", id: number, hunter: number): Promise<void> {
  await row("lineup_entries", ["id", "personId", column, "absent"], [await entity("LINEUP_ENTRY"), hunter, id, true]);
}

/**
 * Show 1 has every hard case. Set 1: a cut at the start, a segue across a private segment, a song
 * sung by someone else, a standard medley, a note with a quote and a quoted work, a song its
 * work's default singer sang to another work's tune, a song Hunter sat out, a cut at the end, and
 * an incomplete setlist. Set 2 has its own band, and Hunter sat it
 * out. Set 3 is private. Show 2 is of a type that does not count; show 3 is private; show 4 was
 * canceled and has no setlist.
 */
async function seed(): Promise<void> {
  const hunter = await person("Robert Hunter", HUNTER_KEY);
  const singer = await person(names.singer, `jane-invented-${tag}`);
  const [alpha, beta, gamma, delta, medleyA, medleyB, hidden] = await Promise.all([
    work(`Alpha ${tag}`, `alpha-${tag}`),
    work(`Beta ${tag}`, `beta-${tag}`),
    work(`Gamma ${tag}`, null),
    work(`Delta ${tag}`, `delta-${tag}`),
    // A standard medley is matched by the works' slugs.
    work(`Medley One ${tag}`, "peggy-o"),
    work(`Medley Two ${tag}`, "dire-wolf"),
    work(names.secretWork, `secret-${tag}`, false),
  ]);
  const setType = await testSetType(tag);
  const placeId = await entity("PLACE");
  await row("places", ["id", "slug"], [placeId, `hall-${tag}`]);
  const placeNameId = await entity("PLACE_NAME");
  await row("place_names", ["id", "placeId", "name", "position"], [placeNameId, placeId, `Invented Hall ${tag}`, 1]);

  const one = await addShow({ slug: `1983-05-07-${tag}`, year: 1983, month: 5, day: 7, bandId: await band(`Band A ${tag}`), placeId, scheduledTime: "20:00" });
  await query(`UPDATE shows SET "placeNameId" = $2 WHERE id = $1`, [one, placeNameId]);
  await addNote(`A public show note ${tag}`, true, one);
  const first = await addSet(one, setType);
  await query(`UPDATE sets SET "incompleteReasonId" = $2 WHERE id = $1`, [first, await listValue("incomplete_reasons", "name", `Tape ran out ${tag}`)]);
  const seg = (key: string, workId: number | null, over: { joins?: boolean; isPublic?: boolean; extent?: string } = {}) => addSegment(first, key, { workId, ...over });
  const opener = await seg("a", alpha, { joins: true });
  await seg("b", beta, { joins: true, isPublic: false });
  const sung = await seg("c", gamma);
  await seg("d", medleyB, { joins: true });
  await seg("e", medleyA, { joins: true });
  await seg("f", medleyB);
  const quoting = await seg("g", delta);
  await seg("h", hidden, { extent: "FRAGMENT" });
  const sitOut = await seg("i", alpha);
  await query(`UPDATE segments SET "cutAtStart" = true WHERE id = $1`, [opener]);
  await query(`UPDATE segments SET "cutAtEnd" = true WHERE id = $1`, [sitOut]);
  await row("vocal_entries", ["id", "segmentId", "personId", "role"], [await entity("VOCAL_ENTRY"), sung, singer, "LEAD"]);
  // A work's default singer (item 33), in the show's lineup, names who sang a song with no vocal
  // entry; a private default singer names no one. The song is sung to another work's tune.
  const epsilon = await work(`Epsilon ${tag}`, `epsilon-${tag}`);
  const secretSinger = await person(names.secretSinger, `secret-singer-${tag}`);
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER"), epsilon, singer]);
  await row("work_singers", ["id", "workId", "personId"], [await entity("WORK_SINGER", false), epsilon, secretSinger]);
  for (const id of [singer, secretSinger]) await row("lineup_entries", ["id", "personId", "showId"], [await entity("LINEUP_ENTRY"), id, one]);
  const byDefault = await seg("ha", epsilon);
  await query(`UPDATE segments SET "tuneFromWorkId" = $2 WHERE id = $1`, [byDefault, beta]);
  await addNote(names.noteWords, true, quoting);
  await addNote(names.secretNote, false, quoting);
  const quotes = (await query<{ id: number }>(`INSERT INTO reference_kinds (name, "ruleKey") VALUES ($1, 'quotes') ON CONFLICT ("ruleKey") DO UPDATE SET name = reference_kinds.name RETURNING id`, [`quotes ${tag}`]))[0].id;
  await row("references",["id", "fromId", "toId", "referenceKindId"], [await entity("REFERENCE"), quoting, alpha, quotes]);
  await satOut("segmentId", sitOut, hunter);

  const second = await addSet(one, await listValue("set_types", "name", `Encore t${tag}`, { displayName: "Encore" }));
  await query(`UPDATE sets SET "bandId" = $2 WHERE id = $1`, [second, await band(`Band B ${tag}`)]);
  await addSegment(second, "a", { workId: beta });
  await satOut("setId", second, hunter);
  const privateSet = await addSet(one, setType, undefined, false);
  await addSegment(privateSet, "a", { workId: await work(names.secretSet, null) });

  const interview = await addShow({ slug: `1983-05-08-${tag}`, year: 1983, month: 5, day: 8 });
  await query(`UPDATE shows SET "showTypeId" = $2 WHERE id = $1`, [interview, await listValue("show_types", "name", "Interview", { includeInStats: false })]);
  await addSegment(await addSet(interview, setType), "a", { workId: alpha });
  const hiddenShow = await addShow({ slug: names.secretShow, year: 1983, month: 5, day: 9, isPublic: false });
  await addSegment(await addSet(hiddenShow, setType), "a", { workId: alpha });
  const canceled = await addShow({ slug: `1983-05-10-${tag}`, year: 1983, month: 5, day: 10, status: "CANCELED" });
  ids = [one, interview, hiddenShow, canceled];
  slugs = [`1983-05-07-${tag}`, `1983-05-08-${tag}`, `1983-05-10-${tag}`];
}

const html = async (card: PublicTimelineCard) => new Response((await prerender(createElement(TimelineCard, { card }))).prelude).text();

/** The card with the show page's own Complete view lines (`getPublicShow`, then `buildShowSetlist` as the page calls it). */
async function withPageLines(card: PublicTimelineCard): Promise<PublicTimelineCard> {
  const page = await getPublicShow(card.slug ?? "", db);
  if (!page) throw new Error(`no show page for ${card.slug}`);
  const lines = buildShowSetlist(page.sets, new Map(), await getPublicSegmentQuotes(page.sets, db));
  return { ...card, lines, listed: hasSetlist(page.sets) };
}

beforeAll(async () => {
  await resetDatabase(db);
  await seed();
});

afterAll(async () => {
  await resetDatabase(db);
});

describe("the timeline cards", () => {
  it("draws the same card as the show page's own Complete view lines, for every hard case", async () => {
    const cards = await getTimelineCards(ids, db);
    // The private show drops out; the others keep the order given.
    expect(cards.map((card) => card.slug)).toEqual(slugs);
    for (const card of cards) {
      const page = await withPageLines(card);
      expect(card.lines.sets).toEqual(page.lines.sets);
      expect(card.lines.notes).toEqual(page.lines.notes);
      expect(await html(card)).toBe(await html(page));
    }
    // The cases are in the data: they are not equal by being empty.
    const drawn = await html(cards[0]);
    const line = cards[0].lines.sets[0].line;
    expect(line.some((entry) => entry.titles.length === 2 && entry.titles[0].title === `Medley One ${tag}`)).toBe(true);
    expect(line[0]).toMatchObject({ cutBefore: true, joinsNext: true });
    expect(line.at(-1)).toMatchObject({ cutAfter: true, satOut: true });
    expect(cards[0].lines.sets[1]).toMatchObject({ satOut: true, band: `Band B ${tag}` });
    expect(cards[0].lines.sets[0].incomplete).not.toBeNull();
    const notes = cards[0].lines.notes.map((note) => note.text);
    expect(notes).toContain(quoteNote([`Alpha ${tag}`]));
    expect(notes).toContain(names.noteWords);
    expect(drawn).toContain(names.singer);
    expect(drawn).toContain(`Alpha ${tag}`);
    const byDefault = line.flatMap((entry) => entry.titles).find((title) => title.title === `Epsilon ${tag}`);
    expect(byDefault?.singers).toMatchObject({ byOther: true, people: [{ name: names.singer }] });
    expect(notes.some((note) => note.includes(`Beta ${tag}`))).toBe(true);
    for (const secret of [names.secretNote, names.secretWork, names.secretSet, names.secretShow, names.secretSinger]) expect(JSON.stringify(cards)).not.toContain(secret);
  });

  it("marks the segments by the counting rules: a card's marks are the union of the two rules", async () => {
    const segmentIds = async (where: object) => (await db.segment.findMany({ where: { AND: [where, { set: { showId: { in: ids } } }] }, select: { id: true }, orderBy: { id: "asc" } })).map((one) => one.id);
    const union = [...new Set([...(await segmentIds(playedOrHeardWhere())), ...(await segmentIds(atUncountedShowWhere()))])].sort((a, b) => a - b);
    const marked = await segmentIds(performedAtListedShowWhere({ showId: { in: ids } }));
    expect(marked).toEqual(union);
    // The show of a type that does not count is in it; so the union is not one rule alone.
    expect(marked.length).toBeGreaterThan((await segmentIds(playedOrHeardWhere())).length);
  });

  it("draws the same card as the full show card", async () => {
    const [lean, full] = await Promise.all([getTimelineCards(ids, db), getShowCards(ids, db)]);
    expect(await Promise.all(lean.map(html))).toEqual(await Promise.all(full.map(html)));
  });

  it("reads a lineup entry on one song only for the shows asked for, and never for a hidden song or set", async () => {
    const onSongs = async (showIds: number[]) => (await cardLineupSql(db, { bandIds: [], showIds, setIds: [] })).flatMap((entry) => entry.segmentId ?? []);
    // Hunter sat out the last song of show 1.
    const [satOutSong] = (await query<{ id: number }>(`SELECT g.id FROM segments g JOIN sets s ON s.id = g."setId" WHERE s."showId" = $1 AND g."sortKey" = 'i'`, [ids[0]])).map((one) => one.id);
    expect(await onSongs(ids)).toEqual([satOutSong]);
    expect(await onSongs(ids.slice(1))).toEqual([]);
    for (const hidden of [`id = ${satOutSong}`, `id = (SELECT "setId" FROM segments WHERE id = ${satOutSong})`]) {
      await query(`UPDATE entities SET "isPublic" = false WHERE ${hidden}`);
      try {
        expect(await onSongs(ids)).toEqual([]);
      } finally {
        await query(`UPDATE entities SET "isPublic" = true WHERE ${hidden}`);
      }
    }
  });

  it("reads the cards in eleven queries, with the place tree, whatever the number of shows", async () => {
    const counter = queryCounter();
    try {
      await getTimelineCards(ids.slice(0, 1), counter.client);
      expect(counter.count()).toBe(11);
      counter.reset();
      await getTimelineCards(ids, counter.client);
      expect(counter.count()).toBe(11);
      counter.reset();
      expect(await getTimelineCards([], counter.client)).toEqual([]);
      expect(counter.count()).toBe(0);
    } finally {
      await counter.client.$disconnect();
    }
  });
});
