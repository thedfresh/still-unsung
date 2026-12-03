import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicWorkPage, listPublicWorkAddresses, publicWorkExists } from "@/lib/data/public/work";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { getPrisma } from "@/lib/db";
import { jsonLdText, workJsonLd } from "@/lib/json-ld";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { parseQuery, songListParamsSchema } from "@/lib/validation/song-list";
import { creditView, songSummary } from "@/lib/works/song-words";
import { resetDatabase } from "../support/reset-database";
import { seedPublicSongs, type PublicSongFixture } from "../support/public-song-seed";

const db = getPrisma();

let queries = 0;
const counting = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
  log: [{ emit: "event", level: "query" }],
});
counting.$on("query", () => {
  queries += 1;
});

let fixture: PublicSongFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicSongs();
});

afterAll(async () => {
  await counting.$disconnect();
});

const list = (params: Record<string, string> = {}) => listPublicSongs(parseQuery(songListParamsSchema, params), db);

async function mainPage() {
  const work = await getPublicWorkPage(fixture.slugs.main, db);
  expect(work).not.toBeNull();
  return work!;
}

describe("the song page's read (A3.2, A3.4)", () => {
  it("lists only the shown other names; never a match spelling or a hidden other name (item 142)", async () => {
    const work = await mainPage();
    expect(work.alsoKnownAs).toEqual([`Shown Name ${fixture.tag}`]);
    // A match spelling finds nothing in the public list either.
    expect((await list({ q: `MATCH-SPELLING-${fixture.tag}` })).total).toBe(0);
    expect((await list({ q: `Shown Name ${fixture.tag}` })).rows.map((row) => row.title)).toEqual([fixture.titles.main]);
  });

  it("leaves nothing private in the result: no wording, no private person, note, version or source", async () => {
    const work = await mainPage();
    const plays = await getPublicWorkPerformances(work.id, 1, db);
    const text = `${JSON.stringify(work)} ${JSON.stringify(plays)} ${jsonLdText(workJsonLd(work, "https://example.test/x"))} ${songSummary(work, plays)}`;
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
    const songs = JSON.stringify(await list({ q: fixture.tag }));
    for (const secret of fixture.secret) expect(songs, secret).not.toContain(secret);
  });

  it("gives the credits as attributed, with 'credited as' where the printed credit differs (item 67)", async () => {
    const view = creditView((await mainPage()).credits);
    expect(view.main.map((line) => line.names)).toEqual([`Writer ${fixture.tag}`, `Player ${fixture.tag} (probable)`]);
    expect(view.creditedAs).toEqual([{ role: `Words ${fixture.tag}`, names: `Writer ${fixture.tag} and Player ${fixture.tag}` }]);
  });

  it("gives the singer, the notes, the album, the outside link, the book and the versions by name", async () => {
    const work = await mainPage();
    expect(work.singers.map((singer) => singer.name)).toEqual([`Singer ${fixture.tag}`]);
    expect(work.notes.map((note) => note.body)).toEqual([`Public song note ${fixture.tag}`]);
    expect(work.sources).toEqual([expect.objectContaining({ title: `Test Album ${fixture.tag}`, kind: "album", place: "track 3" })]);
    expect(work.links).toEqual([{ label: `Test Wiki ${fixture.tag}`, url: `https://example.test/wiki/main-${fixture.tag}`, identifies: true }]);
    expect(work.writtenAbout.map((item) => item.title)).toEqual([`Test Book ${fixture.tag}`]);
    expect(work.versions).toEqual([
      expect.objectContaining({ name: `Studio Version ${fixture.tag}`, usual: true, sources: [`Test Album ${fixture.tag}`], variants: [expect.objectContaining({ name: `Late Variant ${fixture.tag}` })] }),
    ]);
    expect(workJsonLd(work, "https://example.test/x")).toMatchObject({ "@type": "MusicComposition", sameAs: [`https://example.test/wiki/main-${fixture.tag}`] });
  });

  it("shows a suite's parts in order, the works also part of it, and the suite on a part's page (item 143)", async () => {
    const suite = await getPublicWorkPage(fixture.slugs.suite, db);
    expect(suite?.suite?.parts.map((part) => part.title)).toEqual([fixture.titles.main, fixture.titles.part]);
    expect(suite?.suite?.alsoAtTimes.map((item) => item.work.title)).toEqual([fixture.titles.sometimes]);
    expect((await mainPage()).partOf.map((work) => work.title)).toEqual([fixture.titles.suite]);
  });

  it("returns null for an unknown or private work", async () => {
    expect(await getPublicWorkPage("no-such-song", db)).toBeNull();
    expect(await publicWorkExists(`private-${fixture.tag}`, db)).toBe(false);
    expect(await publicWorkExists(fixture.slugs.main, db)).toBe(true);
    expect((await listPublicWorkAddresses(db)).map((row) => row.slug)).not.toContain(`private-${fixture.tag}`);
  });

  it("runs a fixed number of queries", async () => {
    queries = 0;
    await getPublicWorkPage(fixture.slugs.main, counting);
    expect(queries).toBeLessThanOrEqual(9);
  });
});

describe("every time played (A3.3) and the counting rules (item 80)", () => {
  it("counts once per show; partials count; fragments, soundchecks, private shows and records on air do not", async () => {
    const plays = await getPublicWorkPerformances((await mainPage()).id, 1, db);
    expect(plays.total).toBe(2);
    expect(plays.rows.map((row) => row.show.slug)).toEqual([fixture.showSlugs[0], fixture.showSlugs[3]]);
    expect(plays.first?.slug).toBe(fixture.showSlugs[0]);
    expect(plays.last?.slug).toBe(fixture.showSlugs[3]);
  });

  it("gives the song before and after, links the first segment, and counts the gap in counted shows", async () => {
    const plays = await getPublicWorkPerformances((await mainPage()).id, 1, db);
    const [first, second] = plays.rows;
    expect(first.segmentId).toBe(fixture.firstSegmentId);
    // The song before has a private work; the private segment drops out; the reprise is skipped.
    expect(first.before).toEqual({ title: "Title not public", href: null });
    expect(first.after).toEqual({ title: fixture.titles.closer, href: null });
    expect(first.gap).toBeNull();
    expect(second.before).toBeNull();
    expect(second.after).toEqual({ title: fixture.titles.opener, href: `/songs/${fixture.slugs.opener}` });
    // Shows 2 and 3 count (the opener is complete there); show 3 has only a fragment of the song.
    expect(second.gap).toBe(2);
  });

  it("runs a fixed number of queries for the performances", async () => {
    queries = 0;
    await getPublicWorkPerformances((await mainPage()).id, 1, counting);
    // One more than before HSA-291: the show index (kept once per request in the app, read per call here).
    expect(queries).toBeLessThanOrEqual(6);
  });
});

describe("the song list (A3.1)", () => {
  it("gives times played, first and last; marks and filters the never-played", async () => {
    const all = await list({ q: fixture.tag, sort: "plays" });
    const byTitle = new Map(all.rows.map((row) => [row.title, row]));
    // Shows 1 to 5: the opener is in a counting set at each.
    expect(byTitle.get(fixture.titles.opener)?.plays).toBe(5);
    expect(byTitle.get(fixture.titles.main)).toMatchObject({ plays: 2, first: { slug: fixture.showSlugs[0] }, last: { slug: fixture.showSlugs[3] } });
    expect(byTitle.get(fixture.titles.never)?.plays).toBe(0);
    expect(all.rows[0].title).toBe(fixture.titles.opener);
    const never = await list({ q: fixture.tag, played: "never" });
    expect(never.rows.map((row) => row.title)).toContain(fixture.titles.never);
    expect(never.rows.every((row) => row.plays === 0)).toBe(true);
    expect(all.rows.map((row) => row.title)).not.toContain(`PRIVATE-WORK-${fixture.tag}`);
  });

  it("sorts by title without the leading article", async () => {
    const titles = (await list({ q: fixture.tag })).rows.map((row) => row.title);
    // "The Suite" sorts under S, after "Sometimes Part".
    const t = fixture.titles;
    expect(titles).toEqual([t.closer, t.main, t.never, t.opener, t.part, t.sometimes, t.suite]);
  });
});

describe("the show page links to song pages", () => {
  it("links a song with a page, and never a private work", async () => {
    const show = await getPublicShow(fixture.showSlugs[0], db);
    const items = buildShowSetlist(show!.sets).sets[0].items;
    expect(items.map((item) => item.href)).toEqual([`/songs/${fixture.slugs.opener}`, null, `/songs/${fixture.slugs.main}`, `/songs/${fixture.slugs.main}`, null]);
    expect(JSON.stringify(items)).not.toContain(`private-${fixture.tag}`);
  });
});
