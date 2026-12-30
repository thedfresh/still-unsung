import { beforeEach, describe, expect, it } from "vitest";
import { getPublicBandPage, listPublicBands } from "@/lib/data/public/band";
import { getPublicPersonPage } from "@/lib/data/public/person";
import { getPrisma } from "@/lib/db";
import { visibleWhere } from "@/lib/data/visibility";
import { cardGroups } from "@/components/ui/show/card-groups";
import { yearSpanText } from "@/lib/data/wording";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { countedShowIds, showsByBand } from "@/lib/data/counting";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { addSet, addShow, entity, listValue, row, testSetType } from "../support/show-builder";
import { query } from "../support/auth-fixtures";
import { seedPublicBands, type PublicBandFixture } from "../support/public-band-seed";

const db = getPrisma();

/**
 * The queries of one band page with every show card (HSA-316, HSA-557): 13 before the cards (HSA-425),
 * 19 with them (one is the sets and segments Hunter sat out, HSA-400), 22 since the cards draw the
 * show page's notes (HSA-585: the segments' notes, the lineup and the quotes). A band of 100 shows
 * or more takes the batched segment read: two more. 23 since the notes and quotes start from the
 * segments' IDs alone, one small query, so they need not wait for the full segment rows (HSA-600).
 * Still 23 with the timeline cards (HSA-601): eleven plain queries with the place tree, for any
 * number of shows, with no batched read. 31 with the facts of the key facts and the pill row
 * (HSA-675, `flagsOfShowIds`): the show index, the public bands, the three kinds of show, the
 * recordings and the sets of the band's shows, still for any number of shows.
 */
const BAND_PAGE_QUERIES = 31;

let fixture: PublicBandFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicBands();
});


async function bandPage(slug: string) {
  const band = await getPublicBandPage(slug, db);
  expect(band).not.toBeNull();
  return band!;
}

async function personPage(slug: string) {
  const person = await getPublicPersonPage(slug, db);
  expect(person).not.toBeNull();
  return person!;
}

describe("the band pages: one counting rule (item 80)", () => {
  it("counts a show once, under its own band; a band that only played a set lists it apart (HSA-425)", async () => {
    // Four counted shows with band A named. A spurious show and a private show do not count.
    // The show of band B has one set by band A: it counts for B, and A lists it, uncounted.
    const a = await bandPage(fixture.slugs.bandA);
    expect(a.totalShows).toBe(4);
    expect(a.shows.rows.map((row) => row.slug)).toEqual([fixture.showSlugs.first, fixture.showSlugs.guest, fixture.showSlugs.absent, fixture.showSlugs.late]);
    expect(a.first?.slug).toBe(fixture.showSlugs.first);
    expect(a.last?.slug).toBe(fixture.showSlugs.late);
    expect(a.setOnlyShows.map((show) => show.slug)).toEqual([fixture.showSlugs.sitIn]);
    const b = await bandPage(fixture.slugs.bandB);
    expect(b.totalShows).toBe(1);
    expect(b.setOnlyShows).toEqual([]);
  });

  it("gives a show with a set by another band to its own band only; the band counts add up to the counted shows", async () => {
    const own = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [own, `Band X ${fixture.tag}`, `band-x-${fixture.tag}`, true]);
    const slug = `1980-03-01-band-x-${fixture.tag}`;
    const showId = await addShow({ slug, year: 1980, month: 3, day: 1, bandId: own });
    const guestBand = (await db.band.findFirstOrThrow({ where: { slug: fixture.slugs.bandB } })).id;
    const guestSet = await addSet(showId, await testSetType(fixture.tag));
    await db.set.update({ where: { id: guestSet }, data: { bandId: guestBand } });
    const guest = await bandPage(fixture.slugs.bandB);
    expect(guest.totalShows).toBe(1);
    expect(guest.setOnlyShows.map((show) => show.slug)).toEqual([slug]);
    expect((await bandPage(`band-x-${fixture.tag}`)).totalShows).toBe(1);
    const total = (await showsByBand(db)).reduce((sum, count) => sum + count.total, 0);
    expect(total).toBe(await db.show.count({ where: { id: { in: await countedShowIds(db) }, bandId: { not: null }, band: visibleWhere("band") } }));
  });

  it("keeps a band that only played sets off the band list; its page still lists those shows apart", async () => {
    const own = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [own, `Band Y ${fixture.tag}`, `band-y-${fixture.tag}`, true]);
    const guest = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [guest, `Band Z ${fixture.tag}`, `band-z-${fixture.tag}`, false]);
    const slug = `1981-04-01-band-y-${fixture.tag}`;
    const showId = await addShow({ slug, year: 1981, month: 4, day: 1, bandId: own });
    const guestSet = await addSet(showId, await testSetType(fixture.tag));
    await db.set.update({ where: { id: guestSet }, data: { bandId: guest } });
    const list = await listPublicBands(db);
    const listed = [...list.main, ...list.other, ...list.sitIn, ...list.acts].map((band) => band.slug);
    expect(listed).toContain(`band-y-${fixture.tag}`);
    expect(listed).not.toContain(`band-z-${fixture.tag}`);
    const page = await bandPage(`band-z-${fixture.tag}`);
    expect(page.totalShows).toBe(0);
    expect(page.setOnlyShows.map((show) => show.slug)).toEqual([slug]);
  });

  it("lists the public members with their dates, instruments and the sings flag, and leaves out a private person", async () => {
    const a = await bandPage(fixture.slugs.bandA);
    expect(a.members).toHaveLength(1);
    expect(a.members[0]).toMatchObject({
      person: { name: fixture.names.jane, slug: fixture.slugs.jane },
      instruments: [`guitar ${fixture.tag}`],
      sings: true,
      date: { dateYear: 1977, dateEndYear: 1978 },
    });
  });
});

describe("a member's instruments on the band page", () => {
  it("fall back to the musician's default instruments when the membership names none", async () => {
    const tim = await db.person.findFirstOrThrow({ where: { slug: fixture.slugs.tim }, select: { id: true } });
    const band = await db.band.findFirstOrThrow({ where: { slug: fixture.slugs.bandA }, select: { id: true } });
    const instrument = await listValue("instruments", "name", `fiddle-${fixture.tag}`, { displayName: `fiddle ${fixture.tag}` });
    await query(`INSERT INTO person_instruments ("personId", "instrumentId") VALUES ($1, $2)`, [tim.id, instrument]);
    const id = await entity("LINEUP_ENTRY");
    await query(`INSERT INTO lineup_entries (id, "personId", "bandId", "dateYear", "updatedAt") VALUES ($1, $2, $3, 1977, now())`, [id, tim.id, band.id]);
    const members = (await bandPage(fixture.slugs.bandA)).members;
    expect(members.find((member) => member.person.slug === fixture.slugs.tim)?.instruments).toEqual([`fiddle ${fixture.tag}`]);
  });
});

describe("a band page in the round 3 style", () => {
  it("lists an invented band's members and its shows as cards, grouped by year", async () => {
    const a = await bandPage(fixture.slugs.bandA);
    expect(a.members.map((member) => member.person.name)).toEqual([fixture.names.jane]);
    const years = cardGroups(a.shows.rows, "year").map((group) => [group.title, group.cards.map((card) => card.slug)]);
    expect(years).toEqual([
      ["1977", [fixture.showSlugs.first]],
      ["1978", [fixture.showSlugs.guest, fixture.showSlugs.absent]],
      ["1979", [fixture.showSlugs.late]],
    ]);
    expect(yearSpanText(a.first?.date.dateYear ?? null, a.last?.date.dateYear ?? null)).toBe("1977–1979");
  });

  it("reads a fixed number of queries, whatever the number of shows", async () => {
    const counter = queryCounter();
    try {
      await getPublicBandPage(fixture.slugs.bandB, counter.client);
      const one = counter.count();
      counter.reset();
      await getPublicBandPage(fixture.slugs.bandA, counter.client);
      expect(counter.count()).toBe(one);
      expect(one).toBe(BAND_PAGE_QUERIES);
    } finally {
      await counter.client.$disconnect();
    }
  });
});

describe("the sections of the band list", () => {
  /** A band with one show in the year given, of a type that counts or not. */
  async function bandWithShow(name: string, isHunterBand: boolean, year: number, counts = true): Promise<string> {
    const id = await entity("BAND");
    const slug = `${name}-${fixture.tag}`;
    await row("bands", ["id", "name", "slug", "isHunterBand"], [id, `Band ${name}`, slug, isHunterBand]);
    const show = await addShow({ slug: `${year}-05-01-${slug}`, year, month: 5, day: 1, bandId: id });
    if (!counts) await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [await listValue("show_types", "name", `Studio Session ${fixture.tag}`, { includeInStats: false }), show]);
    return slug;
  }

  it("puts an early band with the ad hoc bands though it is not flagged as his, in the order of the first show", async () => {
    const late = await bandWithShow("late", true, 1986);
    const early = await bandWithShow("early", false, 1963);
    const guest = await bandWithShow("guest", false, 1992);
    const list = await listPublicBands(db);
    const slugs = (bands: { slug: string | null }[]) => bands.map((band) => band.slug);
    expect(slugs(list.other).filter((slug) => slug === late || slug === early)).toEqual([early, late]);
    expect(slugs(list.sitIn)).toContain(guest);
  });

  it("counts a band's studio session in its total (item 224)", async () => {
    const slug = await bandWithShow("session", true, 1973, false);
    const card = (await listPublicBands(db)).other.find((band) => band.slug === slug);
    expect(card).toMatchObject({ shows: 1, first: 1973, last: 1973 });
  });
});

describe("studio sessions and interviews on the band and person pages (item 189)", () => {
  it("lists a studio session of the band and its member, marked by type, and counts it in the totals (item 224)", async () => {
    const bandA = (await db.band.findFirstOrThrow({ where: { slug: fixture.slugs.bandA } })).id;
    const slug = `1977-06-01-studio-${fixture.tag}`;
    const id = await addShow({ slug, year: 1977, month: 6, day: 1, bandId: bandA });
    const type = await listValue("show_types", "name", `Studio Session ${fixture.tag}`, { includeInStats: false });
    await query(`UPDATE shows SET "showTypeId" = $1 WHERE id = $2`, [type, id]);

    const a = await bandPage(fixture.slugs.bandA);
    expect(a.totalShows).toBe(5);
    expect(a.shows.rows).toHaveLength(5);
    // The band list counts the session too.
    const card = (await listPublicBands(db)).other.find((band) => band.slug === fixture.slugs.bandA);
    expect(card).toMatchObject({ shows: 5, first: 1977, last: 1979 });
    expect(a.first?.slug).toBe(fixture.showSlugs.first);
    expect(a.shows.rows.find((card) => card.slug === slug)?.kind).toBe(`Studio Session ${fixture.tag}`);

    // Jane was a member on that date: the row is hers, marked, and her totals include it.
    const jane = await personPage(fixture.slugs.jane);
    expect(jane.totalShows).toBe(3);
    expect(jane.asMember).toBe(3);
    expect(jane.shows.rows).toHaveLength(3);
    expect(jane.shows.rows.find((row) => row.show.slug === slug)?.kind).toBe(`Studio Session ${fixture.tag}`);
    expect(jane.shows.rows.find((row) => row.show.slug === fixture.showSlugs.first)?.kind).toBeNull();
  });
});

describe("the person pages: the lineup rules (item 84)", () => {
  it("counts a member from the band's lineup on the show's date, and drops a show where the member was absent", async () => {
    const jane = await personPage(fixture.slugs.jane);
    // 1977-03 and 1978-05 are inside her dates. 1978-09 is marked absent. 1979-01 is after her dates.
    expect(jane.shows.rows.map((row) => row.show.slug)).toEqual([fixture.showSlugs.first, fixture.showSlugs.guest]);
    expect(jane.totalShows).toBe(2);
    expect(jane.asMember).toBe(2);
    expect(jane.asGuest).toBe(0);
    expect(jane.shows.rows[0]).toMatchObject({ role: "member", instruments: [`guitar ${fixture.tag}`] });
    expect(jane.shows.rows[0]?.band?.name).toBe(fixture.names.bandA);
  });

  it("puts a guest's instruments on that show's row, and the songs sung in the page's own list, not on the rows", async () => {
    // Gus, a possible guest on flute at 1978-05, sang one of its three songs and played on the other two.
    const gus = await personPage(fixture.slugs.gus);
    expect(gus.shows.rows).toHaveLength(1);
    expect(gus.shows.rows[0]).toMatchObject({
      show: { slug: fixture.showSlugs.guest },
      role: "guest",
      band: { name: fixture.names.bandA },
      certainty: "POSSIBLE",
      instruments: [`flute ${fixture.tag}`],
    });
    // No setlists on the person page (HSA-615): the rows carry no songs.
    expect(gus.shows.rows.every((row) => !("sang" in row))).toBe(true);
    expect(gus.sang.map((work) => [work.title, work.shows])).toEqual([[fixture.names.duet, 1]]);
    expect(gus).toMatchObject({ totalShows: 1, asGuest: 1, asMember: 0, bandCount: 1 });
    // Jane sang at the first show only: one song, one show.
    const jane = await personPage(fixture.slugs.jane);
    expect(jane.shows.rows).toHaveLength(2);
    expect(jane.sang.map((work) => [work.title, work.shows])).toEqual([[fixture.names.song, 1]]);
    expect(jane.bandCount).toBe(1);
  });

  it("reads the person page in a fixed number of queries, whatever the number of rows", async () => {
    const counter = queryCounter();
    try {
      const counts: number[] = [];
      for (const slug of [fixture.slugs.gus, fixture.slugs.jane]) {
        counter.reset();
        expect(await getPublicPersonPage(slug, counter.client)).not.toBeNull();
        counts.push(counter.count());
      }
      // One show and two shows: the same reads. The songs on each row add no query. The "Sang"
      // list reads flat (HSA-620): five reads in place of one nested read.
      // One read says which of the bands have a page, and one which shows have a recording.
      expect(counts[0]).toBe(counts[1]);
      expect(counts[0]).toBeLessThanOrEqual(19);
    } finally {
      await counter.client.$disconnect();
    }
  });
});

describe("Robert Hunter's own person page (item 127)", () => {
  it("has an appearance at every counted show: a member of his bands (or with no band), a guest of the others", async () => {
    // A solo band with no members and no lineup entry for Hunter, and a show of the invented band B (not his).
    const hunter = await entity("PERSON");
    await row("people", ["id", "name", "key", "slug"], [hunter, `Robert Hunter ${fixture.tag}`, HUNTER_KEY, `robert-hunter-${fixture.tag}`]);
    const solo = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [solo, `Solo ${fixture.tag}`, `solo-${fixture.tag}`, true]);
    await addShow({ slug: `1981-02-01-hunter-solo-${fixture.tag}`, year: 1981, month: 2, day: 1, bandId: solo });
    await addShow({ slug: `1981-03-01-hunter-none-${fixture.tag}`, year: 1981, month: 3, day: 1 });
    const hunterPage = await personPage(`robert-hunter-${fixture.tag}`);
    // His Shows tile equals the number of counted shows: every show the rules count, including the two new ones.
    const counted = await countedShowIds(db);
    expect(counted.length).toBeGreaterThanOrEqual(7);
    expect(hunterPage.totalShows).toBe(counted.length);
    expect(hunterPage.shows.rows).toHaveLength(counted.length);
    const roleOf = (slug: string) => hunterPage.shows.rows.find((r) => r.show.slug === slug)?.role;
    expect(roleOf(`1981-02-01-hunter-solo-${fixture.tag}`)).toBe("member");
    expect(roleOf(`1981-03-01-hunter-none-${fixture.tag}`)).toBe("member");
    expect(roleOf(fixture.showSlugs.sitIn)).toBe("guest");
    expect(hunterPage.asMember + hunterPage.asGuest).toBe(hunterPage.totalShows);
  });
});

describe("the person page's row colour (HSA-420)", () => {
  it("follows the show's band, not the band of a set in the show", async () => {
    const ownBand = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [ownBand, `Band C ${fixture.tag}`, `roadhog`, true]);
    const setBand = await entity("BAND");
    await row("bands", ["id", "name", "slug", "isHunterBand"], [setBand, `Band D ${fixture.tag}`, `band-d-${fixture.tag}`, false]);
    const showId = await addShow({ slug: `1981-02-01-colour-${fixture.tag}`, year: 1981, month: 2, day: 1, bandId: ownBand });
    const setId = await addSet(showId, await testSetType(fixture.tag));
    await db.set.update({ where: { id: setId }, data: { bandId: setBand } });
    const personId = await entity("PERSON");
    await row("people", ["id", "name", "key", "slug"], [personId, `Pat Colour ${fixture.tag}`, `pat-${fixture.tag}`, `pat-${fixture.tag}`]);
    await row("lineup_entries", ["id", "personId", "bandId", "dateYear"], [await entity("LINEUP_ENTRY"), personId, ownBand, 1981]);
    const found = await personPage(`pat-${fixture.tag}`);
    expect(found.shows.rows).toHaveLength(1);
    expect(found.shows.rows[0].showBand).toEqual({ slug: "roadhog", isHunterBand: true });
    expect(found.shows.rows[0].band?.slug).toBe("roadhog");
  });
});
