import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { getPublicBandPage, listPublicBandAddresses, listPublicBands, publicBandExists } from "@/lib/data/public/band";
import { loadBandCounts } from "@/lib/data/public/band-queries";
import { getPublicPersonPage, listPublicPersonAddresses, publicPersonExists } from "@/lib/data/public/person";
import { listPublicPeople } from "@/lib/data/public/person-list";
import { getPublicShow } from "@/lib/data/public/show";
import { getPrisma } from "@/lib/db";
import { bandJsonLd, jsonLdText, personJsonLd } from "@/lib/json-ld";
import { personListParamsSchema } from "@/lib/validation/people-list";
import { parseQuery } from "@/lib/validation/song-list";
import { resetDatabase } from "../support/reset-database";
import { seedPublicBands, type PublicBandFixture } from "../support/public-band-seed";

const db = getPrisma();

let queries = 0;
const counting = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
  log: [{ emit: "event", level: "query" }],
});
counting.$on("query", () => {
  queries += 1;
});

let fixture: PublicBandFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicBands();
});

afterAll(async () => {
  await counting.$disconnect();
});

const people = (params: Record<string, string> = {}) => listPublicPeople(parseQuery(personListParamsSchema, params), db);

async function bandPage(slug: string, page = 1) {
  const band = await getPublicBandPage(slug, page, db);
  expect(band).not.toBeNull();
  return band!;
}

async function personPage(slug: string, page = 1) {
  const person = await getPublicPersonPage(slug, page, db);
  expect(person).not.toBeNull();
  return person!;
}

describe("the band pages: one counting rule (item 80)", () => {
  it("counts the shows of a band: its own, and those where one of its sets played", async () => {
    // Four counted shows with the band named, and one show of another band with a set of this band.
    // A spurious show and a private show do not count.
    const a = await bandPage(fixture.slugs.bandA);
    expect(a.totalShows).toBe(5);
    expect(a.shows.rows.map((row) => row.show.slug)).toEqual([
      fixture.showSlugs.first,
      fixture.showSlugs.sitIn,
      fixture.showSlugs.guest,
      fixture.showSlugs.absent,
      fixture.showSlugs.late,
    ]);
    expect(a.first?.slug).toBe(fixture.showSlugs.first);
    expect(a.last?.slug).toBe(fixture.showSlugs.late);
    expect((await bandPage(fixture.slugs.bandB)).totalShows).toBe(1);
  });

  it("gives no show to a band from a private set, and no count to a private band (HSA-269)", async () => {
    // The private band's show holds a private set of band A: band A does not get the show.
    const a = await bandPage(fixture.slugs.bandA);
    expect(a.shows.rows.map((row) => row.show.slug)).not.toContain(fixture.privateSetShow);
    const counts = await loadBandCounts(db);
    expect(counts.map((row) => row.bandId)).not.toContain(fixture.hiddenBandId);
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

  it("lists the works written for the band, the notes, the sources and the outside links; never a private one", async () => {
    const a = await bandPage(fixture.slugs.bandA);
    expect(a.worksWrittenFor.map((work) => work.title)).toEqual([fixture.names.song]);
    expect(a.notes.map((one) => one.body)).toEqual([`Public band note ${fixture.tag}`]);
    expect(a.writtenAbout.map((one) => one.title)).toEqual([`Band History ${fixture.tag}`]);
    expect(a.links).toEqual([{ label: `Band Wiki ${fixture.tag}`, url: `https://example.test/band/band-${fixture.tag}`, identifies: true }]);
    const text = JSON.stringify(a);
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
  });

  it("splits the list into Hunter's own bands and the bands he sat in with, with counts, and drops a private band", async () => {
    const list = await listPublicBands(db);
    const own = list.own.find((row) => row.slug === fixture.slugs.bandA);
    expect(own).toMatchObject({ shows: 5, members: 1, isHunterBand: true });
    expect(list.sitIn.find((row) => row.slug === fixture.slugs.bandB)).toMatchObject({ shows: 1, members: 0, isHunterBand: false });
    expect(JSON.stringify(list)).not.toContain(fixture.slugs.hiddenBand);
  });

  it("finds a band by slug for the proxy and the sitemap, and not a private one", async () => {
    expect(await publicBandExists(fixture.slugs.bandA, db)).toBe(true);
    expect(await publicBandExists(fixture.slugs.hiddenBand, db)).toBe(false);
    expect(await publicBandExists("no-such-band", db)).toBe(false);
    const slugs = (await listPublicBandAddresses(db)).map((row) => row.slug);
    expect(slugs).toContain(fixture.slugs.bandA);
    expect(slugs).not.toContain(fixture.slugs.hiddenBand);
  });

  it("reads a band page in a fixed number of queries", async () => {
    queries = 0;
    await getPublicBandPage(fixture.slugs.bandA, 1, counting);
    expect(queries).toBeLessThanOrEqual(10);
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
    expect(jane.shows.rows[0]).toMatchObject({ role: "member", sings: true, instruments: [`guitar ${fixture.tag}`] });
    expect(jane.shows.rows[0]?.band?.name).toBe(fixture.names.bandA);
  });

  it("counts a guest from the lineup of the show", async () => {
    const gus = await personPage(fixture.slugs.gus);
    expect(gus.totalShows).toBe(1);
    expect(gus.shows.rows[0]).toMatchObject({ role: "guest", band: null, instruments: [`flute ${fixture.tag}`] });
    expect(gus.asGuest).toBe(1);
    expect(gus.instruments).toEqual([`flute ${fixture.tag}`]);
  });

  it("gives the bands with dates, what the person sang and the credits", async () => {
    const jane = await personPage(fixture.slugs.jane);
    expect(jane.bands).toHaveLength(1);
    expect(jane.bands[0]).toMatchObject({ band: { name: fixture.names.bandA }, sings: true, date: { dateYear: 1977, dateEndYear: 1978 } });
    expect(jane.sang).toEqual([{ workId: expect.any(Number), title: fixture.names.song, slug: fixture.slugs.song, shows: 1, roles: ["lead"] }]);
    expect(jane.credits).toMatchObject([{ work: { title: fixture.names.song }, role: `words ${fixture.tag}`, kind: "AS_CREDITED" }]);
    expect(jane.notes.map((one) => one.body)).toEqual([`Public person note ${fixture.tag}`]);
  });

  it("never selects or shows the email, a private note or a private person", async () => {
    const jane = await personPage(fixture.slugs.jane);
    const text = JSON.stringify(jane) + jsonLdText(personJsonLd(jane, "https://example.test/people/x"));
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
    const everyone = JSON.stringify(await people({ who: "all" }));
    for (const secret of fixture.secret) expect(everyone, secret).not.toContain(secret);
    const band = await bandPage(fixture.slugs.bandA);
    expect(jsonLdText(bandJsonLd(band, "https://example.test/bands/x"))).not.toContain(fixture.secret[0]);
  });

  it("finds a person by slug, and not a private one", async () => {
    expect(await publicPersonExists(fixture.slugs.jane, db)).toBe(true);
    expect(await publicPersonExists(fixture.slugs.hiddenPerson, db)).toBe(false);
    const slugs = (await listPublicPersonAddresses(db)).map((row) => row.slug);
    expect(slugs).toContain(fixture.slugs.gus);
    expect(slugs).not.toContain(fixture.slugs.hiddenPerson);
  });

  it("reads a person page in a fixed number of queries", async () => {
    queries = 0;
    await getPublicPersonPage(fixture.slugs.jane, 1, counting);
    expect(queries).toBeLessThanOrEqual(12);
  });
});

describe("the people list", () => {
  it("lists musicians with instruments, bands and counts, and leaves out a private person", async () => {
    const list = await people({ q: fixture.tag });
    const jane = list.rows.find((row) => row.slug === fixture.slugs.jane);
    expect(jane).toMatchObject({ shows: 2, instruments: [`guitar ${fixture.tag}`], bands: [{ name: fixture.names.bandA }] });
    expect(list.rows.find((row) => row.slug === fixture.slugs.gus)).toMatchObject({ shows: 1 });
    expect(list.rows.some((row) => row.slug === fixture.slugs.hiddenPerson)).toBe(false);
  });

  it("shows a person with no lineup and no instrument only in the group of everyone", async () => {
    expect((await people({ q: fixture.tag })).rows.some((row) => row.slug === fixture.slugs.tim)).toBe(false);
    expect((await people({ q: fixture.tag, who: "all" })).rows.some((row) => row.slug === fixture.slugs.tim)).toBe(true);
  });

  it("searches names, instruments and bands, and sorts by shows", async () => {
    expect((await people({ q: `flute ${fixture.tag}` })).rows.map((row) => row.slug)).toEqual([fixture.slugs.gus]);
    expect((await people({ q: fixture.names.bandA.toLowerCase() })).rows.map((row) => row.slug)).toEqual([fixture.slugs.jane]);
    expect((await people({ q: fixture.tag, sort: "shows" })).rows.map((row) => row.slug)).toEqual([fixture.slugs.jane, fixture.slugs.gus]);
  });
});

describe("the show page links", () => {
  it("gives the lineup of a show the page address of a public person with a slug", async () => {
    const show = await getPublicShow(fixture.showSlugs.guest, db);
    const gus = show?.lineup.find((line) => line.name === fixture.names.gus);
    expect(gus?.personSlug).toBe(fixture.slugs.gus);
    expect(show?.band?.slug).toBe(fixture.slugs.bandA);
  });
});
