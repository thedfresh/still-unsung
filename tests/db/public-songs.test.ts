import { beforeEach, describe, expect, it } from "vitest";
import { getTimelineCards } from "@/lib/data/cards";
import { flagsOfShowIds } from "@/lib/data/public/chosen-shows";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getPublicSongPerformances, getPublicWorkPerformances, getPublicWorkPerformancesInFull } from "@/lib/data/public/work-performances";
import type { PublicPerformanceRow, PublicPerformances } from "@/lib/data/public/work-types";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { seedPublicSongs, seedSongWithManyRows, type PublicSongFixture } from "../support/public-song-seed";
import { query } from "../support/auth-fixtures";
import { addSet, addShow, addSegment, entity, listValue, row, testSetType } from "../support/show-builder";

const db = getPrisma();

let fixture: PublicSongFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicSongs();
});


/** The rows that count as plays: the list also holds the fragments and soundchecks. */
function counted<Row extends PublicPerformanceRow>(plays: PublicPerformances<Row>): Row[] {
  return plays.rows.filter((row) => row.kind === "played");
}

async function mainPage() {
  const work = await getPublicWorkPage(fixture.slugs.main, db);
  expect(work).not.toBeNull();
  return work!;
}

describe("every time played (A3.3) and the counting rules (item 80)", () => {
  it("counts once per show; partials count; fragments, soundchecks, private shows and records on air do not", async () => {
    const plays = await getPublicWorkPerformances((await mainPage()).id, db);
    expect(plays.total).toBe(2);
    expect(counted(plays).map((row) => row.show.slug)).toEqual([fixture.showSlugs[0], fixture.showSlugs[3]]);
    expect(plays.first?.slug).toBe(fixture.showSlugs[0]);
    expect(plays.last?.slug).toBe(fixture.showSlugs[3]);
  });

  it("lists every instance by date: a fragment between two counted plays has no gap, and the next counted play ignores it", async () => {
    const all = await getPublicWorkPerformances((await mainPage()).id, db);
    expect(all.rows.map((row) => [row.show.slug, row.kind, row.gap])).toEqual([
      [fixture.showSlugs[0], "played", null],
      [fixture.showSlugs[2], "fragment", null],
      [fixture.showSlugs[3], "played", 2],
      [fixture.showSlugs[4], "soundcheck", null],
    ]);
    expect([all.total, all.rows.length]).toEqual([2, 4]);
  });
});

describe("the song page's facts and table", () => {
  it("marks a song played once as Only, never First or Final, and gives it no longest gap", async () => {
    const closer = await db.work.findFirstOrThrow({ where: { title: fixture.titles.closer }, select: { id: true } });
    const plays = await getPublicWorkPerformances(closer.id, db);
    expect(plays.rows.map((row) => [row.show.slug, row.mark])).toEqual([[fixture.showSlugs[0], "only"]]);
    expect(plays.longestGap).toBeNull();
  });

  it("gives the longest gap and the show that ends it, marks the first and the final play, and names each row's set", async () => {
    const plays = await getPublicWorkPerformancesInFull((await mainPage()).id, db);
    expect(plays.longestGap).toMatchObject({ gap: 2, from: { slug: counted(plays)[0].show.slug }, show: { slug: fixture.showSlugs[3] } });
    expect(counted(plays).map((row) => row.mark)).toEqual(["first", "final"]);
    expect(counted(plays).map((row) => row.set)).toEqual([`set ${fixture.tag}`, `set ${fixture.tag}`]);
    // No band in the fixture: the band column says none rather than guess.
    expect(counted(plays).map((row) => row.band)).toEqual([null, null]);
  });

  it("gives the set's own band when it has one, else the show's band", async () => {
    const showBand = await entity("BAND");
    await row("bands", ["id", "name", "slug"], [showBand, `Show Band ${fixture.tag}`, `show-band-${fixture.tag}`]);
    const setBand = await entity("BAND");
    await row("bands", ["id", "name", "slug"], [setBand, `Set Band ${fixture.tag}`, `set-band-${fixture.tag}`]);
    // Both shows of the main song's two counted plays have the show band; the second one's set has its own.
    await query(`UPDATE shows SET "bandId" = $1 WHERE slug = ANY($2)`, [showBand, [fixture.showSlugs[0], fixture.showSlugs[3]]]);
    await query(`UPDATE sets SET "bandId" = $1 WHERE "showId" = (SELECT id FROM shows WHERE slug = $2)`, [setBand, fixture.showSlugs[3]]);
    const plays = await getPublicWorkPerformancesInFull((await mainPage()).id, db);
    expect(counted(plays).map((row) => row.band)).toEqual([
      { name: `Show Band ${fixture.tag}`, slug: `show-band-${fixture.tag}` },
      { name: `Set Band ${fixture.tag}`, slug: `set-band-${fixture.tag}` },
    ]);
  });

  it("puts the lyrics link (a reading link) apart from the other outside links", async () => {
    const work = await mainPage();
    expect(work.links.map((link) => [link.label, link.forReading])).toEqual(
      expect.arrayContaining([[`Lyrics Site ${fixture.tag}`, true], [`Test Wiki ${fixture.tag}`, false]]),
    );
  });
});

describe("the row's colour (HSA-420)", () => {
  it("follows the show's band, while the Band column names the set's band", async () => {
    const band = async (name: string, slug: string, isHunterBand: boolean) => {
      const id = await entity("BAND");
      await row("bands", ["id", "name", "slug", "isHunterBand"], [id, name, slug, isHunterBand]);
      return id;
    };
    const a = await band(`Band A ${fixture.tag}`, `roadhog`, true);
    const b = await band(`Band B ${fixture.tag}`, `band-b-${fixture.tag}`, false);
    const slug = `1979-01-01-colour-${fixture.tag}`;
    const showId = await addShow({ slug, year: 1979, month: 1, day: 1, bandId: a });
    const setId = await addSet(showId, await testSetType(fixture.tag));
    await db.set.update({ where: { id: setId }, data: { bandId: b } });
    const work = await mainPage();
    await addSegment(setId, "a", { workId: work.id });
    const plays = await getPublicWorkPerformancesInFull(work.id, db);
    const play = plays.rows.find((r) => r.show.slug === slug);
    expect(play?.showBand).toEqual({ slug: "roadhog", isHunterBand: true });
    expect(play?.band).toMatchObject({ name: `Band B ${fixture.tag}` });
  });
});

describe("what a song page reads for its size and tab", () => {
  /** A song played at `count` shows in two sets, at a place and with a band, the first one with a recording. */
  async function songAt(count: number): Promise<{ id: number; slug: string }> {
    const slug = `many-${count}-${fixture.tag}`;
    const id = await entity("WORK");
    await row("works", ["id", "title", "slug", "workKindId"], [id, `Many ${count} ${fixture.tag}`, slug, (await db.work.findFirstOrThrow({ select: { workKindId: true } })).workKindId]);
    const band = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [band, `Band ${count} ${fixture.tag}`, `band-${count}-${fixture.tag}`, true]);
    const reading = await listValue("set_types", "name", "Reading", { displayName: "Reading" });
    for (let i = 1; i <= count; i++) {
      const showId = await addShow({ slug: `1980-01-0${i}-${slug}`, year: 1980, month: 1, day: i, bandId: band });
      const setId = await addSet(showId, i === 2 ? reading : await testSetType(fixture.tag));
      await addSegment(setId, "a", { workId: id });
    }
    return { id, slug };
  }

  it("gives nothing, the one row in full, the setlists of a few, and for many the tab asked for", async () => {
    const none = await songAt(0);
    expect(await getPublicSongPerformances(none, {}, db)).toMatchObject({ tab: null, list: { kind: "none" } });
    const one = await songAt(1);
    expect(await getPublicSongPerformances(one, {}, db)).toMatchObject({ tab: null, list: { kind: "one", row: { set: "First set", band: { name: `Band 1 ${fixture.tag}` } } } });
    const few = await songAt(3);
    expect(await getPublicSongPerformances(few, {}, db)).toMatchObject({ tab: null, list: { kind: "setlists" } });
    const many = await songAt(6);
    expect(await getPublicSongPerformances(many, {}, db)).toMatchObject({ tab: "dates", list: { kind: "dates" } });
    expect(await getPublicSongPerformances(many, { view: "setlists" }, db)).toMatchObject({ tab: "setlists", list: { kind: "setlists" } });
  });

  /** The list of dates holds what the full cards and the show list's own rule give for its shows, and no setlist. */
  async function datesAgree(song: { id: number; slug: string }): Promise<ShowFlags[]> {
    const { list } = await getPublicSongPerformances(song, {}, db);
    if (list.kind !== "dates") throw new Error(`a list of dates, not ${list.kind}`);
    const ids = list.shows.rows.map((show) => show.id);
    const cards = await getTimelineCards(ids, db);
    expect(list.shows.rows).toEqual(cards.map((card) => Object.fromEntries(Object.entries(card).filter(([key]) => key !== "lines"))));
    const { flags, span } = await flagsOfShowIds(ids, db);
    expect({ flags: list.shows.flags, span: list.shows.span }).toEqual({ flags, span });
    return flags;
  }

  it("gives a list of dates the same shows and facts as the full cards, a reading too", async () => {
    const flags = await datesAgree(await songAt(6));
    expect(flags.map((one) => one.spoken)).toEqual([false, true, false, false, false, false]);
  });

  it("gives the same for a fragment, a quote, a soundcheck, a studio session and a show with a recording", async () => {
    const song = await seedSongWithManyRows(fixture.tag);
    const { id } = await db.work.findFirstOrThrow({ where: { slug: song.slug }, select: { id: true } });
    const showId = async (n: number) => (await db.show.findFirstOrThrow({ where: { slug: song.showSlugs[n] }, select: { id: true } })).id;
    const soundcheck = await listValue("set_types", "name", `Soundcheck ${fixture.tag}`, { displayName: "Soundcheck", includeInStats: false });
    await query(`UPDATE sets SET "setTypeId" = $1 WHERE "showId" = $2`, [soundcheck, await showId(0)]);
    const studio = await listValue("show_types", "name", "Studio session", { includeInStats: false });
    await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [studio, await showId(6)]);
    await row("recordings", ["id", "showId"], [await entity("RECORDING"), await showId(1)]);
    const { rows } = await getPublicWorkPerformances(id, db);
    expect(rows.map((one) => one.kind)).toEqual(["soundcheck", "played", "fragment", "played", "quote", "played", "studio session"]);
    const flags = await datesAgree({ id, slug: song.slug });
    expect(flags.map((one) => one.rec)).toEqual([false, true, false, false, false, false, false]);
    expect(flags.at(-1)?.kind).toBe("studio");
  });
});
