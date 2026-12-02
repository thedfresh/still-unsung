import { beforeAll, describe, expect, it } from "vitest";
import { rawWorkCounts, songPerformances, songsInShow, timesPlayed } from "@/lib/data/counting";
import { getAdjacentPublicShows, getPublicShow } from "@/lib/data/public/show";
import { listPublicShows } from "@/lib/data/public/show-list";
import type { PublicSegment } from "@/lib/data/public/show-types";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { listShows } from "@/lib/data/shows/list";
import { getEntityDetail } from "@/lib/data/entity-lists";
import { getPrisma } from "@/lib/db";
import { numberSongs } from "@/lib/shows/numbering";
import { numbersOf } from "../support/counting-helpers";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { parseQuery, songListParamsSchema } from "@/lib/validation/song-list";
import { seedAgreement, type AgreementCase, type AgreementFixture } from "../support/agreement-seed";
import { resetDatabase } from "../support/reset-database";

// The agreement test (docs/CONVENTIONS.md, "Guardrails"). It is the one check that catches a
// rule that was rewritten rather than copied: every surface must give the same answer for the
// same thing on one seeded fixture. Each foundation ticket replaces its `todo` below with the
// assertion, reading every surface through its real data function.

const db = getPrisma();
let fixture: AgreementFixture;

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedAgreement();
});

describe("the agreement fixture", () => {
  it("holds every hard case", async () => {
    const shows = await db.show.findMany({
      where: { id: { in: Object.values(fixture.shows) } },
      select: { id: true, dateYear: true, dateMonth: true, dateDay: true, orderOnDate: true, timeLabel: true, status: true },
    });
    const byId = new Map(shows.map((s) => [s.id, s]));
    const yearOnly = byId.get(fixture.shows.yearOnly)!;
    expect([yearOnly.dateYear, yearOnly.dateMonth, yearOnly.dateDay]).toEqual([1979, null, null]);

    const early = byId.get(fixture.shows.early)!;
    const late = byId.get(fixture.shows.late)!;
    expect([early.dateYear, early.dateMonth, early.dateDay]).toEqual([late.dateYear, late.dateMonth, late.dateDay]);
    // Only the labels order them: no order on the date, and the late show has the lower ID.
    expect([early.orderOnDate, late.orderOnDate, early.timeLabel, late.timeLabel]).toEqual([null, null, "Early", "Late"]);
    expect(late.id).toBeLessThan(early.id);
    expect(yearOnly.id).toBeGreaterThan(Math.max(...shows.filter((s) => s.id !== yearOnly.id).map((s) => s.id)));
    expect(byId.get(fixture.shows.canceled)!.status).toBe("CANCELED");
    expect(byId.get(fixture.shows.canceledEmpty)!.status).toBe("CANCELED");
    expect(await db.set.count({ where: { showId: fixture.shows.canceledEmpty } })).toBe(0);
    expect(await db.set.count({ where: { showId: fixture.shows.canceled } })).toBe(1);
    const kind = await db.work.findUniqueOrThrow({ where: { id: fixture.works.song }, select: { workKind: { select: { name: true } } } });
    expect(kind.workKind.name).toBe("song");

    const segments = await db.segment.findMany({
      where: { id: { in: Object.values(fixture.segments) } },
      select: { id: true, workId: true, parentId: true, extent: true, entity: { select: { isPublic: true } } },
    });
    const segment = new Map(segments.map((s) => [s.id, s]));
    const { earlyFirst, earlyReprise, container, inContainer, fragment } = fixture.segments;
    expect(segment.get(earlyFirst)!.workId).toBe(segment.get(earlyReprise)!.workId);
    expect(segment.get(inContainer)!.parentId).toBe(container);
    expect(segment.get(container)!.workId).toBe(fixture.works.medley);
    expect(segment.get(fragment)!.extent).toBe("FRAGMENT");
    expect(segment.get(fixture.segments.private)!.entity.isPublic).toBe(false);
    // Public by its own flag, private through its parent (a private container, a private set).
    expect(segment.get(fixture.segments.inPrivateContainer)!.entity.isPublic).toBe(true);
    expect(segment.get(fixture.segments.inPrivateSet)!.entity.isPublic).toBe(true);
    expect((await db.entity.findUniqueOrThrow({ where: { id: fixture.privateSet } })).isPublic).toBe(false);
  });
});

/** Every work ID in a public show's setlist, at any depth. */
function workIdsOf(segments: PublicSegment[]): number[] {
  return segments.flatMap((one) => [...(one.workId === null ? [] : [one.workId]), ...workIdsOf(one.children)]);
}

describe("visibility: one definition (HSA-269)", () => {
  it("says a segment is private through a private container or a private set", async () => {
    const rows = await db.recordVisibility.findMany({
      where: { id: { in: [...Object.values(fixture.segments), fixture.privateSet] } },
      select: { id: true, isPublic: true },
    });
    const shown = new Map(rows.map((one) => [one.id, one.isPublic]));
    const { earlyFirst, inContainer, private: hidden, inPrivateContainer, inPrivateSet } = fixture.segments;
    expect([earlyFirst, inContainer].map((id) => shown.get(id))).toEqual([true, true]);
    expect([hidden, inPrivateContainer, inPrivateSet, fixture.privateSet].map((id) => shown.get(id))).toEqual([false, false, false, false]);
  });

  it("a private segment, a segment in a private container and a private set count nowhere: song page, show list filter, show pages", async () => {
    const privateShows = [fixture.shows.privateSegment, fixture.shows.privateSet];

    // The song page: the shows where the song was played.
    const plays = await getPublicWorkPerformances(fixture.works.song, 1, db);
    const songPageShows = plays.rows.map((row) => row.show.id);
    for (const id of privateShows) expect(songPageShows).not.toContain(id);

    // The show list's song filter, with every show (`all`), so counting rules do not hide them.
    const list = await listPublicShows({ ...PLAIN_SHOW_LIST, song: `Agreement Song ${fixture.tag}`, all: true }, db);
    const listShows = list.cards.map((card) => card.slug);
    for (const key of ["privateSegment", "privateSet"] as const) expect(listShows).not.toContain(fixture.showSlugs[key]);
    expect(listShows).toContain(fixture.showSlugs.early);

    // The show pages: the shows are public, but the song is not in their setlists.
    for (const key of ["privateSegment", "privateSet"] as const) {
      const page = await getPublicShow(fixture.showSlugs[key], db);
      expect(page, key).not.toBeNull();
      const works = page!.sets.flatMap((set) => workIdsOf(set.segments));
      expect(works, key).toContain(fixture.works.other);
      expect(works, key).not.toContain(fixture.works.song);
    }
    expect((await getPublicShow(fixture.showSlugs.privateSet, db))!.sets).toHaveLength(1);
    // The admin lists every show, private parts included: it is not a public surface.
  });
});

// One answer per count (HSA-265): the counting module names each count once, on the counting views.
// Every surface reads it (HSA-279); the last test checks each surface against the module.
describe("counting: one answer per count (HSA-265)", () => {
  const showIds = (keys: AgreementCase[]) => keys.map((key) => fixture.shows[key]);

  it("times the song was played: once per show; a medley's part counts, the container, a fragment, a private segment and a canceled show do not", async () => {
    const played = await timesPlayed(db, Object.values(fixture.works));
    expect(played.get(fixture.works.song)).toMatchObject({
      plays: 4,
      firstShowId: fixture.shows.yearOnly,
      lastShowId: fixture.shows.afterGap,
    });
    // The medley work is only ever a container: it is never played.
    expect(played.has(fixture.works.medley)).toBe(false);
    expect(played.get(fixture.works.later)).toMatchObject({ plays: 1, firstShowId: fixture.shows.afterGap });
  });

  it("including fragments, quotes and teases: the fragment show and the quote count, the canceled show does not", async () => {
    expect(await songPerformances(db, fixture.works.song, true)).toHaveLength(5);
    expect(await songPerformances(db, fixture.works.later, true)).toHaveLength(3);
  });

  it("the song page's list: one row per show with its gap; fragments only on request, with no gap", async () => {
    const plays = await songPerformances(db, fixture.works.song);
    expect(plays.map((row) => row.showId)).toEqual(showIds(["yearOnly", "early", "late", "afterGap"]));
    // Three counted shows lie between the late show and the last one; the canceled shows do not count.
    expect(plays.map((row) => row.gap)).toEqual([null, 0, 0, 3]);
    expect(plays.map((row) => row.debut)).toEqual([true, false, false, false]);
    // The reprise is not a new row: the row points at the first segment.
    expect(plays[1].segmentId).toBe(fixture.segments.earlyFirst);

    const all = await songPerformances(db, fixture.works.song, true);
    expect(all.map((row) => row.showId)).toEqual(showIds(["yearOnly", "early", "late", "fragment", "afterGap"]));
    expect(all.map((row) => [row.kind, row.gap])).toEqual([["played", null], ["played", 0], ["played", 0], ["fragment", null], ["played", 3]]);
  });

  it("first heard as a fragment, then a quote, before the debut", async () => {
    const all = await songPerformances(db, fixture.works.later, true);
    expect(all.map((row) => row.showId)).toEqual(showIds(["fragment", "privateSet", "afterGap"]));
    expect(all.map((row) => [row.kind, row.firstHeard, row.debut, row.gap])).toEqual([
      ["fragment", true, false, null],
      ["quote", false, false, null],
      ["played", false, true, null],
    ]);
    expect(all[0].segmentId).toBe(fixture.segments.laterFragment);
    expect(all[1].segmentId).toBe(fixture.segments.quoting);
  });

  it("the show page's numbers: a reprise continues its song, a container takes no number, a fragment is counted apart", async () => {
    const early = await numbersOf(db, fixture.shows.early);
    expect(early.get(fixture.segments.earlyFirst)).toEqual({ number: 1, continued: false });
    expect(early.get(fixture.segments.earlyReprise)).toEqual({ number: 1, continued: true });
    expect(await songsInShow(db, fixture.shows.early)).toEqual({ songs: 2, fragments: [] });

    const late = await numbersOf(db, fixture.shows.late);
    expect(late.has(fixture.segments.container)).toBe(false);
    expect(late.get(fixture.segments.inContainer)).toEqual({ number: 1, continued: false });
    expect(await songsInShow(db, fixture.shows.late)).toEqual({ songs: 2, fragments: [] });

    const fragmentShow = await songsInShow(db, fixture.shows.fragment);
    expect([fragmentShow.songs, fragmentShow.fragments.length]).toEqual([1, 2]);
    // A private segment and a segment in a private container or set take no number.
    const hidden = await numbersOf(db, fixture.shows.privateSegment);
    for (const id of [fixture.segments.private, fixture.segments.inPrivateContainer]) expect(hidden.has(id)).toBe(false);
    expect((await numbersOf(db, fixture.shows.privateSet)).has(fixture.segments.inPrivateSet)).toBe(false);
  });

  it("the admin's raw counts follow no rule: every show and segment of the work, the canceled and the private ones too", async () => {
    // Every show but the empty canceled one; the early show and the private-segment show have two segments each.
    expect(await rawWorkCounts(db, fixture.works.song)).toEqual({ rawShows: 8, rawSegments: 10 });
  });

  it("every surface reads these counts: song list, song page, show list song filter, show pages, admin (HSA-279)", async () => {
    const { song, later } = fixture.works;
    const played = (await timesPlayed(db, [song])).get(song)!;
    const plays = await songPerformances(db, song);

    // The song list: the same count, first and last show.
    const songs = await listPublicSongs(parseQuery(songListParamsSchema, { q: `Agreement Song ${fixture.tag}` }), db);
    const row = songs.rows.find((one) => one.id === song)!;
    expect([row.plays, row.first?.id, row.last?.id]).toEqual([played.plays, played.firstShowId, played.lastShowId]);

    // The song page: the same rows, gaps and debut; each row carries its time label.
    const page = await getPublicWorkPerformances(song, 1, db);
    expect(page.total).toBe(played.plays);
    expect(page.rows.map((one) => [one.show.id, one.gap, one.debut])).toEqual(plays.map((one) => [one.showId, one.gap, one.debut]));
    expect(page.rows.map((one) => one.show.timeLabel ?? null)).toEqual([null, "Early", "Late", null]);
    expect(page.first?.id).toBe(played.firstShowId);

    // The show list's song filter: the shows with a counted play, in the same order.
    const list = await listPublicShows({ ...PLAIN_SHOW_LIST, song: `Agreement Song ${fixture.tag}` }, db);
    expect(list.cards.map((card) => card.id)).toEqual(plays.map((one) => one.showId));

    // The show pages: the summary's count and the numbers are the module's.
    for (const key of ["early", "late", "fragment"] as const) {
      const show = (await getPublicShow(fixture.showSlugs[key], db))!;
      const counted = await songsInShow(db, fixture.shows[key]);
      expect([show.songCount.songs, show.songCount.fragments.length], key).toEqual([counted.songs, counted.fragments.length]);
      const numbers = await numbersOf(db, fixture.shows[key]);
      for (const [id, n] of numberSongs(show.sets)) {
        expect(n.number === null ? undefined : { number: n.number, continued: n.continued }, `${key} ${id}`).toEqual(numbers.get(id));
      }
    }

    // The admin: the counted figure is the module's; the raw counts are labelled raw.
    const facts = Object.fromEntries((await getEntityDetail("works", song, db))!.facts);
    expect(facts["Played in (counted)"]).toMatchObject({ text: `${played.plays} shows` });
    const raw = await rawWorkCounts(db, song);
    expect(facts["Shows with the work (raw)"]).toMatchObject({ text: `${raw.rawShows} shows` });
    expect(facts["Segments of the work (raw)"]).toBe(`${raw.rawSegments} segments`);
    expect((await listShows("", 1, db, "oldest", { work: song })).total).toBe(raw.rawShows);

    // The song page with fragments: the fragment and the quote in their place, with no gap; the
    // debut, and "first heard" before it.
    const all = await getPublicWorkPerformances(later, 1, db, true);
    expect(all.rows.map((one) => [one.show.id, one.kind, one.gap])).toEqual([
      [fixture.shows.fragment, "fragment", null],
      [fixture.shows.privateSet, "quote", null],
      [fixture.shows.afterGap, "played", null],
    ]);
    expect([all.first?.id, all.firstHeard?.id, all.total]).toEqual([fixture.shows.afterGap, fixture.shows.fragment, 1]);
    const plain = await getPublicWorkPerformances(later, 1, db);
    expect(plain.rows.map((one) => one.show.id)).toEqual([fixture.shows.afterGap]);
    expect(plain.firstHeard?.id).toBe(fixture.shows.fragment);
  });
});

describe("order: one show order (HSA-270)", () => {
  /** The fixture's shows in the show order: the year-only show first in 1979, early before late. */
  const ORDER = ["yearOnly", "early", "late", "fragment", "privateSegment", "privateSet", "canceled", "canceledEmpty", "afterGap"] as const;
  const ids = () => ORDER.map((key) => fixture.shows[key]);

  it("the early show sorts before the late show, and the year-only show first in 1979: every surface", async () => {
    // The view itself.
    const view = await db.showOrder.findMany({ where: { id: { in: ids() } }, orderBy: { ordinal: "asc" }, select: { id: true } });
    expect(view.map((row) => row.id)).toEqual(ids());

    // The public show list and the year page (every show, so counting rules hide none).
    const list = await listPublicShows({ ...PLAIN_SHOW_LIST, date: "1979", all: true }, db);
    expect(list.cards.map((card) => card.id)).toEqual(ids());

    // The show page's previous and next show.
    const around = await getAdjacentPublicShows(fixture.shows.early, db);
    expect([around.prev?.slug, around.next?.slug]).toEqual([fixture.showSlugs.yearOnly, fixture.showSlugs.late]);

    // The admin's shows list, oldest first and newest first.
    const oldest = await listShows("", 1, db, "oldest");
    expect(oldest.rows.map((row) => row.id)).toEqual(ids());
    const newest = await listShows("", 1, db, "newest");
    expect(newest.rows.map((row) => row.id)).toEqual([...ids()].reverse());

    // The song page's list of plays (only counted plays: the fragment and later shows may drop out).
    const plays = await getPublicWorkPerformances(fixture.works.song, 1, db);
    expect(plays.rows.map((row) => row.show.id).slice(0, 3)).toEqual(ids().slice(0, 3));
    expect(plays.first?.id).toBe(fixture.shows.yearOnly);

    // The song list's first show.
    const songs = await listPublicSongs(parseQuery(songListParamsSchema, { q: `Agreement Song ${fixture.tag}` }), db);
    expect(songs.rows.find((row) => row.id === fixture.works.song)?.first?.id).toBe(fixture.shows.yearOnly);
  });
});
