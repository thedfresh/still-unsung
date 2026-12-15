import { beforeEach, describe, expect, it } from "vitest";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { seedPublicSongs, type PublicSongFixture } from "../support/public-song-seed";
import { query } from "../support/auth-fixtures";
import { addSet, addShow, addSegment, entity, row, testSetType } from "../support/show-builder";

const db = getPrisma();

let fixture: PublicSongFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicSongs();
});


/** The rows that count as plays: the list also holds the fragments and soundchecks. */
function counted(plays: Awaited<ReturnType<typeof getPublicWorkPerformances>>) {
  return plays.rows.filter((row) => row.kind === "played");
}

async function mainPage() {
  const work = await getPublicWorkPage(fixture.slugs.main, db);
  expect(work).not.toBeNull();
  return work!;
}

describe("every time played (A3.3) and the counting rules (item 80)", () => {
  it("counts once per show; partials count; fragments, soundchecks, private shows and records on air do not", async () => {
    const plays = await getPublicWorkPerformances((await mainPage()).id, {}, db);
    expect(plays.total).toBe(2);
    expect(counted(plays).map((row) => row.show.slug)).toEqual([fixture.showSlugs[0], fixture.showSlugs[3]]);
    expect(plays.first?.slug).toBe(fixture.showSlugs[0]);
    expect(plays.last?.slug).toBe(fixture.showSlugs[3]);
  });

  it("lists every instance by date: a fragment between two counted plays has no gap, and the next counted play ignores it", async () => {
    const all = await getPublicWorkPerformances((await mainPage()).id, {}, db);
    expect(all.rows.map((row) => [row.show.slug, row.kind, row.gap])).toEqual([
      [fixture.showSlugs[0], "played", null],
      [fixture.showSlugs[2], "fragment", null],
      [fixture.showSlugs[3], "played", 2],
      [fixture.showSlugs[4], "soundcheck", null],
    ]);
    expect([all.total, all.heardCount, all.rowCount]).toEqual([2, 2, 4]);
  });

  it("sorts by gap with the rows that have no gap last, and reverses the date order", async () => {
    const id = (await mainPage()).id;
    const slugsOf = async (options: Parameters<typeof getPublicWorkPerformances>[1]) => (await getPublicWorkPerformances(id, options, db)).rows.map((row) => row.show.slug);
    const [first, fragment, second, soundcheck] = [0, 2, 3, 4].map((i) => fixture.showSlugs[i]);
    // The only gap number is the second play's: the debut, the fragment and the soundcheck have none and follow it in date order.
    expect(await slugsOf({ sort: "gap" })).toEqual([second, first, fragment, soundcheck]);
    expect(await slugsOf({ sort: "gap", dir: "desc" })).toEqual([second, first, fragment, soundcheck]);
    expect(await slugsOf({ dir: "desc" })).toEqual([soundcheck, second, fragment, first]);
  });
});

describe("the song page's facts and table", () => {
  it("marks a song played once as Only, never First or Final, and gives it no longest gap", async () => {
    const closer = await db.work.findFirstOrThrow({ where: { title: fixture.titles.closer }, select: { id: true } });
    const plays = await getPublicWorkPerformances(closer.id, {}, db);
    expect(plays.rows.map((row) => [row.show.slug, row.mark])).toEqual([[fixture.showSlugs[0], "only"]]);
    expect(plays.longestGap).toBeNull();
  });

  it("gives the longest gap and the show that ends it, marks the first and the final play, and names each row's set", async () => {
    const plays = await getPublicWorkPerformances((await mainPage()).id, {}, db);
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
    const plays = await getPublicWorkPerformances((await mainPage()).id, {}, db);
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
    const plays = await getPublicWorkPerformances(work.id, {}, db);
    const play = plays.rows.find((r) => r.show.slug === slug);
    expect(play?.showBand).toEqual({ slug: "roadhog", isHunterBand: true });
    expect(play?.band).toMatchObject({ name: `Band B ${fixture.tag}` });
  });
});
