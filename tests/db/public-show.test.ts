import { beforeEach, describe, expect, it } from "vitest";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicSegmentDetails } from "@/lib/data/public/show-details";
import { getPublicShowSources } from "@/lib/data/public/show-sources";
import { buildShowSources, withSourceMarks } from "@/lib/shows/sources";
import { getPrisma } from "@/lib/db";
import { buildDetailsRows } from "@/lib/shows/details";
import { numberSongs } from "@/lib/data/setlist/numbers";
import { buildShowSetlist, lineupText } from "@/lib/shows/setlist";
import { buildPerformanceNotes } from "@/lib/shows/performance-notes";
import { whoPlayed } from "@/lib/shows/who-played";
import { entity } from "../support/show-builder";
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
    const numbers = [...numberSongs(show.sets).values()].map((one) => one.number);
    expect(numbers.filter((n) => n !== null).length).toBeGreaterThan(0);
  });
});

describe("the Compact view's singers and Performance notes (HSA-382)", () => {
  it("gives a guest singer a card with the song and colours that item; a guest who only played gets no card", async () => {
    const { singer, songGuest, showGuest } = fixture.people;
    await db.person.updateMany({ where: { name: singer }, data: { slug: "test-guest-singer" } });
    const show = await load();
    const setlist = buildShowSetlist(show.sets);
    const notes = buildPerformanceNotes(show.sets, show.lineup);
    const alpha = setlist.sets.flatMap((set) => set.line.flatMap((entry) => entry.titles)).find((title) => title.title === fixture.workTitles.alpha);
    expect(alpha?.singers).toEqual({ people: [{ name: singer, personSlug: "test-guest-singer", isHunter: false }], byOther: true });
    const sang = notes.people.find((person) => person.name === singer);
    expect(sang?.personSlug).toBe("test-guest-singer");
    expect(sang?.sang.map((song) => song.title)).toEqual([fixture.workTitles.alpha]);
    expect(notes.people.find((person) => person.name === songGuest)).toBeUndefined();
    expect(notes.people.find((person) => person.name === showGuest)).toBeUndefined();
    expect(notes.anyOtherSinger).toBe(true);
    // Every other song keeps the plain title, and no private person gets a card.
    expect(setlist.sets.flatMap((set) => set.line.flatMap((entry) => entry.titles)).filter((title) => title.singers.byOther)).toHaveLength(1);
    for (const secret of fixture.secret) expect(JSON.stringify(notes), secret).not.toContain(secret);
  });
});

describe("Who played (HSA-418)", () => {
  it("lists the members, then every guest with where they played: the show, the song, and the set", async () => {
    const { member, showGuest, doubtGuest, songGuest, instrument } = fixture.people;
    const set = await db.set.findFirstOrThrow({ where: { showId: fixture.showId }, orderBy: { position: "asc" } });
    const setGuest = await db.person.create({ data: { id: await entity("PERSON"), key: "set-guest-invented", name: "Set Guest Invented" } });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: setGuest.id, setId: set.id } });
    const show = await load();
    const lines = whoPlayed(show.lineup, show.sets);
    expect(lines.map((one) => one.role)).toEqual(["member", "guest", "guest", "guest", "guest"]);
    const text = lines.map(lineupText);
    expect(text[0]).toBe(`${member} (${instrument})`);
    expect(text).toContain(`with ${showGuest}`);
    expect(text).toContain(`possibly with ${doubtGuest} on ${instrument}`);
    expect(text).toContain(`with ${songGuest} on ${instrument}, on ${fixture.workTitles.alpha}`);
    expect(text.some((one) => one.startsWith("with Set Guest Invented, in "))).toBe(true);
  });

  it("puts a member marked a guest by hand among the guests", async () => {
    const { member } = fixture.people;
    const person = await db.person.findFirstOrThrow({ where: { name: member } });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: person.id, showId: fixture.showId, memberOverride: "GUEST" } });
    const show = await load();
    const roles = show.lineup.map((one) => one.role);
    expect(roles).toContain("guest");
    expect(roles[roles.length - 1]).toBe("guest");
    expect(roles.indexOf("guest")).toBe(roles.filter((role) => role !== "guest").length);
    expect(show.lineup.find((one) => one.name === member)?.role).toBe("guest");
  });

  it("gives a member with no instrument on the membership the instruments recorded for them on the show, set or segment, else the name alone", async () => {
    const { member, instrument } = fixture.people;
    const person = await db.person.findFirstOrThrow({ where: { name: member } });
    await db.lineupInstrument.deleteMany({ where: { lineupEntry: { personId: person.id } } });
    expect((await load()).lineup.find((one) => one.name === member)?.instruments).toEqual([]);
    const harp = await db.instrument.create({ data: { name: "harp-fallback", displayName: "harp" } });
    const alpha = (await load()).sets.flatMap((set) => set.segments).find((one) => one.workTitle === fixture.workTitles.alpha)!;
    const entry = await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: person.id, segmentId: alpha.id } });
    await db.lineupInstrument.create({ data: { lineupEntryId: entry.id, instrumentId: harp.id } });
    const line = (await load()).lineup.find((one) => one.name === member);
    expect(line?.role).toBe("member");
    expect(line?.instruments).toEqual(["harp"]);
    expect(instrument).not.toBe("harp");
    // A membership row of another period or band is not this show: its instrument must not leak.
    await db.lineupInstrument.deleteMany({ where: { lineupEntry: { id: entry.id } } });
    const banjo = await db.instrument.create({ data: { name: "banjo-other", displayName: "banjo" } });
    const { bandId } = await db.show.findUniqueOrThrow({ where: { id: fixture.showId }, select: { bandId: true } });
    const other = await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: person.id, bandId, dateYear: 1960, dateEndYear: 1965 } });
    await db.lineupInstrument.create({ data: { lineupEntryId: other.id, instrumentId: banjo.id } });
    expect((await load()).lineup.find((one) => one.name === member)?.instruments).toEqual([]);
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
      view: { ...view, segments: [...view.segments.values()] },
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
