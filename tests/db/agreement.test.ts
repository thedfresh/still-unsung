import { beforeAll, describe, expect, it } from "vitest";
import { workPlays } from "@/lib/data/counting";
import { showIndex } from "@/lib/data/order";
import { getAdjacentPublicShows, getPublicShow } from "@/lib/data/public/show";
import { getShowCards, listPublicShows } from "@/lib/data/public/show-list";
import type { PublicSegment } from "@/lib/data/public/show-types";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { listShows } from "@/lib/data/shows/list";
import { visibleWhere } from "@/lib/data/visibility";
import { getPrisma } from "@/lib/db";
import { countSongs, numberSongs } from "@/lib/shows/numbering";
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
      select: { id: true, workId: true, extent: true, entity: { select: { isPublic: true } } },
    });
    const segment = new Map(segments.map((s) => [s.id, s]));
    const { earlyFirst, earlyReprise, fragment } = fixture.segments;
    expect(segment.get(earlyFirst)!.workId).toBe(segment.get(earlyReprise)!.workId);
    expect(segment.get(fragment)!.extent).toBe("FRAGMENT");
    expect(segment.get(fixture.segments.private)!.entity.isPublic).toBe(false);
    // Public by its own flag, private through its set.
    expect(segment.get(fixture.segments.inPrivateSet)!.entity.isPublic).toBe(true);
    expect((await db.entity.findUniqueOrThrow({ where: { id: fixture.privateSet } })).isPublic).toBe(false);
  });
});

/** Every work ID in a public show's setlist, at any depth. */
function workIdsOf(segments: PublicSegment[]): number[] {
  return segments.flatMap((one) => [...(one.workId === null ? [] : [one.workId]), ...workIdsOf(one.children)]);
}

describe("visibility: one definition (HSA-269)", () => {
  it("says a segment is private through its own flag or a private set", async () => {
    const segmentIds = Object.values(fixture.segments);
    const [segments, sets] = await Promise.all([
      db.segment.findMany({ where: { id: { in: segmentIds }, ...visibleWhere("segment") }, select: { id: true } }),
      db.set.findMany({ where: { id: fixture.privateSet, ...visibleWhere("set") }, select: { id: true } }),
    ]);
    const visible = new Set([...segments, ...sets].map((one) => one.id));
    const shown = { get: (id: number) => visible.has(id) };
    const { earlyFirst, lateSong, private: hidden, inPrivateSet } = fixture.segments;
    expect([earlyFirst, lateSong].map((id) => shown.get(id))).toEqual([true, true]);
    expect([hidden, inPrivateSet, fixture.privateSet].map((id) => shown.get(id))).toEqual([false, false, false]);
  });

  it("a private segment, and a segment in a private set count nowhere: song page, show list filter, show pages", async () => {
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

// One answer per count (HSA-265, HSA-292): every count comes from the counting module's rules, and
// each page below shows the same answer. The assertions read the pages' own data functions.
describe("counting: one answer per count (HSA-292)", () => {
  const showIds = (keys: AgreementCase[]) => keys.map((key) => fixture.shows[key]);
  /** The counted plays of the song: a fragment, a private segment and a canceled show do not count. */
  const PLAYED: AgreementCase[] = ["yearOnly", "early", "late", "afterGap"];

  it("the song page: one row per counted show, with its gap, first and last", async () => {
    const page = await getPublicWorkPerformances(fixture.works.song, 1, db);
    expect(page.rows.map((row) => row.show.id)).toEqual(showIds(PLAYED));
    expect(page.total).toBe(4);
    // Three counted shows with a play lie between the late show and the last one; the canceled shows do not count.
    expect(page.rows.map((row) => row.gap)).toEqual([null, 0, 0, 3]);
    expect([page.first?.id, page.last?.id]).toEqual(showIds(["yearOnly", "afterGap"]));
    // The reprise is not a new row: the row points at the first segment.
    expect(page.rows[1].segmentId).toBe(fixture.segments.earlyFirst);
  });

  it("the song list: the same times played, first and last as the song page", async () => {
    const list = await listPublicSongs(parseQuery(songListParamsSchema, { q: `Agreement Song ${fixture.tag}` }), db);
    const row = list.rows.find((one) => one.id === fixture.works.song);
    expect([row?.plays, row?.first?.id, row?.last?.id]).toEqual([4, ...showIds(["yearOnly", "afterGap"])]);
    const later = await listPublicSongs(parseQuery(songListParamsSchema, { q: `Agreement Later ${fixture.tag}` }), db);
    expect(later.rows.find((one) => one.id === fixture.works.later)?.plays).toBe(1);
  });

  it("the show list's song filter: the same shows as the song page", async () => {
    const list = await listPublicShows({ ...PLAIN_SHOW_LIST, song: `Agreement Song ${fixture.tag}` }, db);
    expect(list.cards.map((card) => card.id)).toEqual(showIds(PLAYED));
  });

  it("the show page and the show card: a reprise continues its song, a fragment is counted apart", async () => {
    const early = (await getPublicShow(fixture.showSlugs.early, db))!;
    const numbers = numberSongs(early.sets);
    expect(numbers.get(fixture.segments.earlyFirst)).toMatchObject({ number: 1, continued: false });
    expect(numbers.get(fixture.segments.earlyReprise)).toMatchObject({ number: 1, continued: true });
    expect(countSongs(early.sets)).toEqual({ songs: 2, fragments: [] });

    const fragment = (await getPublicShow(fixture.showSlugs.fragment, db))!;
    expect(countSongs(fragment.sets).songs).toBe(1);
    expect(countSongs(fragment.sets).fragments.map((one) => one.title)).toEqual([`Agreement Song ${fixture.tag}`, `Agreement Later ${fixture.tag}`]);
    // The show card in the list says the same.
    const [card] = await getShowCards([fixture.shows.fragment], db);
    expect(card.setlist.sets.flatMap((set) => set.songs.map((song) => song.title))).toEqual([`Other Song ${fixture.tag}`]);
    expect(card.setlist.fragments).toEqual(countSongs(fragment.sets).fragments);
  });

  it("heard before the debut: a fragment, then a quote; neither is a play", async () => {
    const all = await workPlays(db, fixture.works.later, { includeHeard: true });
    expect(all.map((row) => row.showId)).toEqual(showIds(["fragment", "privateSet", "afterGap"]));
    expect(all.map((row) => [row.kind, row.firstHeard, row.debut, row.gap])).toEqual([
      ["fragment", true, false, null],
      ["quote", false, false, null],
      ["played", false, true, null],
    ]);
    expect(all[0].segmentId).toBe(fixture.segments.laterFragment);
    expect(all[1].segmentId).toBe(fixture.segments.quoting);
    expect((await getPublicWorkPerformances(fixture.works.later, 1, db)).rows.map((row) => row.show.id)).toEqual(showIds(["afterGap"]));
  });
});

describe("order: one show order (HSA-270)", () => {
  /** The fixture's shows in the show order: the year-only show first in 1979, early before late. */
  const ORDER = ["yearOnly", "early", "late", "fragment", "privateSegment", "privateSet", "canceled", "canceledEmpty", "afterGap"] as const;
  const ids = () => ORDER.map((key) => fixture.shows[key]);

  it("the early show sorts before the late show, and the year-only show first in 1979: every surface", async () => {
    // The show index.
    const index = await showIndex(db);
    expect(index.sort(ids().reverse(), (id) => id)).toEqual(ids());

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
