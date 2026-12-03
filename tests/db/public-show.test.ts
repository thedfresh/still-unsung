import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { getAdjacentPublicShows, getPublicShow, listPublicShowAddresses, publicShowExists } from "@/lib/data/public/show";
import { getPublicSegmentDetails } from "@/lib/data/public/show-details";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { buildShowSources, withSourceMarks } from "@/lib/shows/sources";
import { getPrisma } from "@/lib/db";
import { buildDetailsRows } from "@/lib/shows/details";
import { jsonLdText, showJsonLd } from "@/lib/json-ld";
import { countSongs, numberSongs } from "@/lib/data/setlist";
import { showSummary } from "@/lib/data/wording";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { sourcesLine } from "@/lib/shows/sources-line";
import { resetDatabase } from "../support/reset-database";
import { seedPublicShow, type PublicShowFixture } from "../support/public-show-seed";

const db = getPrisma();

let queries = 0;
const counting = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
  log: [{ emit: "event", level: "query" }],
});
counting.$on("query", () => {
  queries += 1;
});

let fixture: PublicShowFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicShow();
});

afterAll(async () => {
  await counting.$disconnect();
});

async function load() {
  const show = await getPublicShow(fixture.slug, db);
  expect(show).not.toBeNull();
  return show!;
}

describe("getPublicShow", () => {
  it("returns the fixture show with its sets, notes, bill and recording", async () => {
    const show = await load();
    expect(show.date).toMatchObject({ dateYear: 1980, dateMonth: 11, dateDay: 14 });
    expect(show.sets.map((set) => set.label)).toHaveLength(2);
    expect(show.bill.map((entry) => entry.role)).toEqual(["opener"]);
    expect(show.notes).toHaveLength(1);
    expect(show.recordings).toHaveLength(1);
    expect(show.recordings[0].links[0].url).toBe(`https://example.test/details/test-${fixture.slug.split("-").pop()}`);
  });

  it("leaves nothing private in the result, anywhere", async () => {
    const show = await load();
    const text = JSON.stringify(show);
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
    const setlist = buildShowSetlist(show.sets);
    const page = `${jsonLdText(showJsonLd(show))} ${showSummary(show)} ${JSON.stringify(setlist)} ${sourcesLine(show.citations).join(" ")}`;
    for (const secret of fixture.secret) expect(page, secret).not.toContain(secret);
  });

  it("returns null for an unknown slug and for a private show", async () => {
    expect(await getPublicShow("no-such-show", db)).toBeNull();
    await db.entity.update({ where: { id: fixture.showId }, data: { isPublic: false } });
    expect(await getPublicShow(fixture.slug, db)).toBeNull();
    expect(await publicShowExists(fixture.slug, db)).toBe(false);
  });

  it("shows no title for a work that is not public, and keeps the private segment out", async () => {
    const items = buildShowSetlist((await load()).sets).sets[0].items;
    expect(items.map((item) => item.title)).toContain("Title not public");
    // Alpha, Tease, Gamma, Delta, a talk, the hidden-title row, Beta and Delta of the joined run: the private segments are not items.
    expect(items).toHaveLength(8);
  });

  it("keeps the segue chain across a private segment, and shows the fragment inline", async () => {
    const items = buildShowSetlist((await load()).sets).sets[0].items;
    // Alpha runs into a private segment, which runs into the tease: Alpha still runs into it.
    expect(items[0].joinsNext).toBe(true);
    expect(items[1].title).toContain("Tease");
    expect(items[1].footnotes).not.toEqual([]);
  });

  it("gives the songs their footnotes: partial with its portion, a cut, a public note, a singer, a guest", async () => {
    const setlist = buildShowSetlist((await load()).sets);
    const texts = setlist.footnotes.map((note) => note.text);
    expect(texts).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Partial: last verse only/),
        "The recording starts after the song began.",
        expect.stringContaining("Public segment note"),
        expect.stringMatching(/^Sung by Guest Singer/),
        expect.stringMatching(/^With Song Guest .* \(zither .*\), guest\.$/),
      ]),
    );
    expect(setlist.sets[0].items[0].aside).toMatch(/^to the tune of Gamma/);
  });

  it("lists the public summary of each talk segment and no private one", async () => {
    expect(buildShowSetlist((await load()).sets).talk.map((entry) => entry.summary)).toEqual([expect.stringContaining("A talk about the weather")]);
  });

  it("reads a set as flat items, with a private segment dropped and no nesting", async () => {
    const items = buildShowSetlist((await load()).sets).sets[0].items;
    expect(items.map((item) => item.title).filter((title) => title.startsWith("Beta") || title.startsWith("Delta"))).toEqual([
      expect.stringContaining("Delta"),
      expect.stringContaining("Beta"),
      expect.stringContaining("Delta"),
    ]);
    expect(items.every((item) => !("children" in item))).toBe(true);
  });

  it("numbers and counts by the counting rules", async () => {
    const show = await load();
    // A set is a flat list (data-model item 148): a segment counts by itself. Numbered: Alpha,
    // Gamma (partial), Delta, the private-title song, Beta, the improvised piece's work (its
    // first stretch) and the fixed suite with no parts listed. Continued: Delta again, Beta in the
    // encore, the woven Beta and the piece's spoken stretch. The tease is a fragment.
    const count = countSongs(show.sets);
    expect(count.songs).toBe(7);
    expect(count.fragments).toEqual([{ title: expect.stringContaining("Tease"), aborted: false }]);
    const numbers = [...numberSongs(show.sets).values()].filter((n) => n.continued);
    expect(numbers).toHaveLength(4);
    expect(showSummary(show)).toMatch(/: 7 songs and a fragment of Tease /);
  });

  it("builds the lineup from the band's members on the date, with the show's guests", async () => {
    const show = await load();
    expect(show.lineup.map((line) => [line.name.split(" ").slice(0, 2).join(" "), line.role, line.instruments.length])).toEqual([
      ["Band Member", "member", 1],
      ["Show Guest", "guest", 0],
    ]);
    expect(show.lineupFromBand).toBe(false);
  });

  it("gives the show group, the kinds of evidence, what was written about it and what mentions it", async () => {
    const show = await load();
    expect(show.groups.map((group) => group.name)).toEqual([expect.stringMatching(/^Spring Tour/)]);
    // The setlist's source has no kind; the recording was listened to; the poster and the flyer
    // are public sources. The private poster and the citation with only a private source say nothing.
    expect(sourcesLine(show.citations)).toEqual([
      "source",
      expect.stringMatching(/recording, listened$/),
      expect.stringMatching(/^poster /),
      expect.stringMatching(/^flyer /),
    ]);
    expect(show.writtenAbout.map((item) => item.title)).toEqual([expect.stringMatching(/^Book About The Show/)]);
    expect(show.mentionedIn).toEqual([expect.objectContaining({ label: "March 2, 1981", showSlug: expect.stringMatching(/^1981-03-02-/) })]);
  });

  it("runs a fixed number of queries, whatever the show holds", async () => {
    queries = 0;
    await getPublicShow(fixture.slug, counting);
    // One more than before HSA-292: the counting marks (`countedIn`), one query for both rules.
    // Two more for the place line (E14): the ids of the place chain, then the places. Both are fixed.
    expect(queries).toBeLessThanOrEqual(13);
  });
});

describe("getPublicSegmentDetails (the Details view)", () => {
  async function detailsRows() {
    const show = await load();
    const details = await getPublicSegmentDetails(show.sets, db);
    return { show, details, sets: buildDetailsRows(show.sets, details) };
  }

  it("leaves no private text in the result: not the usual wording, a rendition's words, words as heard or a private target", async () => {
    const { details, sets } = await detailsRows();
    const text = `${JSON.stringify([...details.values()])} ${JSON.stringify(sets)}`;
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
    for (const visible of fixture.detailsVisible) expect(text, visible).toContain(visible);
  });

  it("names every passage by words, never by its code", async () => {
    const { sets } = await detailsRows();
    const alpha = sets[0].rows[0];
    const sung = alpha.lines.find((line) => line.label === "Sung")?.items ?? [];
    expect(sung).toEqual([expect.stringMatching(/^Shown first line /), "chorus", expect.stringMatching(/^Down by the test river .* \(changed\)$/), "chorus"]);
    const text = JSON.stringify(sets);
    for (const code of fixture.passageCodes) expect(text).not.toMatch(new RegExp(`"${code}"|\\b${code}\\b`));
  });

  it("shows the version only when it is not the usual one", async () => {
    const { show, details } = await detailsRows();
    const alphaId = show.sets[0].segments[0].id;
    expect(details.get(alphaId)?.wordsVersion).toMatch(/^Live version /);
    const live = await db.segment.findUniqueOrThrow({ where: { id: alphaId }, select: { wordsVersionId: true, workId: true } });
    await db.work.update({ where: { id: live.workId! }, data: { displayVersionId: live.wordsVersionId } });
    expect((await getPublicSegmentDetails(show.sets, db)).get(alphaId)?.wordsVersion).toBeNull();
  });

  it("prints words as heard only for a segment whose words are public", async () => {
    const { sets } = await detailsRows();
    const piece = sets[1].rows.find((row) => row.kind === "piece")?.piece;
    expect(piece?.blocks.map((block) => (block.kind === "stretch" ? [block.isWords, block.text] : ["woven", block.sung]))).toEqual([
      [false, expect.stringMatching(/^He sings of leaving town /)],
      ["woven", expect.stringMatching(/^“When the test tide comes .*…”$/)],
      [true, expect.stringMatching(/^Public stretch words /)],
    ]);
    expect(piece?.notes.map((note) => note.text)).toEqual([expect.stringMatching(/^Stretch Person .* \(person\)\. Mentions /)]);
  });

  it("runs four queries at most, whatever the show holds", async () => {
    const show = await load();
    queries = 0;
    await getPublicSegmentDetails(show.sets, counting);
    expect(queries).toBeLessThanOrEqual(4);
  });
});

describe("getPublicShowSources (the Sources view)", () => {
  async function sourcesView() {
    const show = await load();
    const [evidence, details] = await Promise.all([getPublicShowSources(show, db), getPublicSegmentDetails(show.sets, db)]);
    const view = buildShowSources(show, evidence);
    const rows = withSourceMarks(buildDetailsRows(show.sets, details), view.segments);
    const text = JSON.stringify({
      citations: evidence.citations,
      segments: [...evidence.segments.values()],
      view: { ...view, segments: [...view.segments.values()], lineup: [...view.lineup.values()] },
      rows,
      recordings: show.recordings,
    });
    return { show, evidence, view, rows, text };
  }

  it("leaves no private text: no excerpt, private contributor, private source or its place", async () => {
    const { text } = await sourcesView();
    for (const secret of fixture.secret) expect(text, secret).not.toContain(secret);
    for (const visible of fixture.sourcesVisible) expect(text, visible).toContain(visible);
  });

  it("drops a citation whose only evidence is private, and keeps a private contributor unnamed", async () => {
    const { evidence } = await sourcesView();
    expect(evidence.citations.some((c) => c.aspect === "SHOW_PLACE")).toBe(false);
    const date = evidence.citations.find((c) => c.aspect === "SHOW_DATE");
    expect(date).toMatchObject({ hasContributor: true, contributor: null, source: { title: expect.stringMatching(/^Test Flyer /) } });
  });

  it("gives every cited claim a footnote, and each recording the claims it supports", async () => {
    const { show, view } = await sourcesView();
    expect(view.claims.find((c) => c.label === "Bill")?.notes).toHaveLength(1);
    expect(view.claims.find((c) => c.label === "Date")?.notes).toHaveLength(1);
    expect(view.segments.get(show.sets[0].segments[0].id)?.notes).toHaveLength(1);
    expect(view.recordings[0].supports.map((s) => s.claim)).toEqual(["Setlist: as below"]);
    expect(view.notes.map((n) => n.number)).toEqual(view.notes.map((_, i) => i + 1));
  });

  it("runs two queries at most, whatever the show holds", async () => {
    const show = await load();
    queries = 0;
    await getPublicShowSources(show, counting);
    expect(queries).toBeLessThanOrEqual(2);
  });
});

describe("listPublicShowAddresses", () => {
  it("lists the public shows with a slug, and no private one", async () => {
    const slugs = (await listPublicShowAddresses(db)).map((row) => row.slug);
    expect(slugs).toContain(fixture.slug);
    for (const secret of fixture.secret) expect(slugs).not.toContain(secret);
  });
});

describe("getAdjacentPublicShows", () => {
  async function addShow(slug: string, year: number, month: number | null, day: number | null, isPublic = true) {
    const { id } = await db.entity.create({ data: { kind: "SHOW", isPublic } });
    await db.show.create({ data: { id, slug, dateYear: year, dateMonth: month, dateDay: day } });
    return id;
  }

  it("finds the neighbours in date order, skips private shows, and puts a year-only date first", async () => {
    await addShow("b-1980-year", 1980, null, null);
    await addShow("c-private", 1980, 11, 15, false);
    await addShow("d-1980-12", 1980, 12, 1);
    await addShow("a-1979", 1979, null, null);
    const { prev, next } = await getAdjacentPublicShows(fixture.showId, db);
    expect(prev?.slug).toBe("b-1980-year");
    expect(next?.slug).toBe("d-1980-12");
    const first = await getAdjacentPublicShows((await db.show.findFirstOrThrow({ where: { slug: "a-1979" } })).id, db);
    expect(first.prev).toBeNull();
    expect(first.next?.slug).toBe("b-1980-year");
  });
});
