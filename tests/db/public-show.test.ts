import { beforeEach, describe, expect, it } from "vitest";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentDetails } from "@/lib/data/public/show-details";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { buildShowSources, withSourceMarks } from "@/lib/shows/sources";
import { getPrisma } from "@/lib/db";
import { buildDetailsRows } from "@/lib/shows/details";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { resetDatabase } from "../support/reset-database";
import { seedPublicShow, type PublicShowFixture } from "../support/public-show-seed";

const db = getPrisma();

let fixture: PublicShowFixture;

beforeEach(async () => {
  await resetDatabase(db);
  fixture = await seedPublicShow();
});

async function load() {
  const show = await getPublicShow(fixture.slug, db);
  expect(show).not.toBeNull();
  return show!;
}

describe("getPublicShow (the facts of the Show view)", () => {
  it("loads the show type, Hunter's part and why a set is incomplete, and numbers the songs", async () => {
    const type = await db.showType.create({ data: { name: "Radio session" } });
    const reason = await db.incompleteReason.create({ data: { name: "Inferred from the tape" } });
    const first = await db.set.findFirstOrThrow({ where: { showId: fixture.showId }, orderBy: { position: "asc" } });
    await db.show.update({ where: { id: fixture.showId }, data: { showTypeId: type.id, hunterParticipationCertainty: "PROBABLE" } });
    await db.set.update({ where: { id: first.id }, data: { incompleteReasonId: reason.id } });
    const show = await load();
    expect(show).toMatchObject({ showType: "Radio session", hunterCertainty: "PROBABLE", hunterAbsent: false });
    expect(show.sets[0].incompleteReason).toBe("Inferred from the tape");
    expect(show.sets[1].incompleteReason).toBeNull();
    const numbers = buildShowSetlist(show.sets).sets.flatMap((set) => set.items.map((item) => item.number));
    expect(numbers.filter((n) => n !== null).length).toBeGreaterThan(0);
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

  it("drops a citation whose only evidence is private, and keeps a private contributor unnamed", async () => {
    const { evidence } = await sourcesView();
    expect(evidence.citations.some((c) => c.aspect === "SHOW_PLACE")).toBe(false);
    const date = evidence.citations.find((c) => c.aspect === "SHOW_DATE");
    expect(date).toMatchObject({ hasContributor: true, contributor: null, source: { title: expect.stringMatching(/^Test Flyer /) } });
  });
});
