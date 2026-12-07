import { beforeAll, describe, expect, it } from "vitest";
import { BUSTOUT_GAP } from "@/lib/counting";
import { showStats, workPlays } from "@/lib/data/counting";
import { getPlaceEditData } from "@/lib/data/places/edit";
import { placeCounts } from "@/lib/data/places";
import { getPublicPlacePage } from "@/lib/data/public/place";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicShowGaps } from "@/lib/data/public/show-details";
import { listPublicShows } from "@/lib/data/public/show-list";
import type { PublicSegment } from "@/lib/data/public/show-types";
import { listPublicSongs } from "@/lib/data/public/work-list";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { getPrisma } from "@/lib/db";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { parseQuery } from "@/lib/lists/query";
import { songListParamsSchema } from "@/lib/validation/song-list";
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

/** Every work ID in a public show's setlist. */
function workIdsOf(segments: PublicSegment[]): number[] {
  return segments.flatMap((one) => (one.workId === null ? [] : [one.workId]));
}

describe("visibility: one definition (HSA-269)", () => {

  it("a private segment, and a segment in a private set count nowhere: song page, show list filter, show pages", async () => {
    const privateShows = [fixture.shows.privateSegment, fixture.shows.privateSet];

    // The song page: the shows where the song was played.
    const plays = await getPublicWorkPerformances(fixture.works.song, {}, db);
    const songPageShows = plays.rows.filter((row) => row.kind === "played").map((row) => row.show.id);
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

  it("the song list: the same times played, first and last as the song page", async () => {
    const list = await listPublicSongs(parseQuery(songListParamsSchema, { q: `Agreement Song ${fixture.tag}` }), db);
    const row = list.rows.find((one) => one.id === fixture.works.song);
    expect([row?.plays, row?.first?.id, row?.last?.id]).toEqual([4, ...showIds(["yearOnly", "afterGap"])]);
    const later = await listPublicSongs(parseQuery(songListParamsSchema, { q: `Agreement Later ${fixture.tag}` }), db);
    expect(later.rows.find((one) => one.id === fixture.works.later)?.plays).toBe(1);
  });

  it("the Details view: the gap of a song at a show equals the song page's gap (HSA-266)", async () => {
    for (const key of ["yearOnly", "early", "late", "afterGap"] as const) {
      const stat = (await showStats(db, fixture.shows[key])).get(fixture.works.song);
      const play = (await workPlays(db, fixture.works.song)).find((one) => one.showId === fixture.shows[key]);
      expect(stat, key).toBeDefined();
      expect([stat?.segmentId, stat?.gap, stat?.debut], key).toEqual([play?.segmentId, play?.gap, play?.debut]);
      // The Show view's comeback flag is the song page's gap against the one threshold (HSA-325).
      expect(stat?.bustout, key).toBe(play?.gap != null && play.gap >= BUSTOUT_GAP);
    }
    const page = await getPublicWorkPerformances(fixture.works.song, {}, db);
    expect(page.rows.find((row) => row.show.id === fixture.shows.afterGap)?.gap).toBe(3);
  });

  it("the show page and the song page give the same mark: only, first or final (HSA-378)", async () => {
    const cases = [
      [fixture.works.song, "yearOnly", "first"],
      [fixture.works.song, "early", null],
      [fixture.works.song, "afterGap", "final"],
      // Played once, after a fragment and a quote: only, never first or final.
      [fixture.works.later, "afterGap", "only"],
    ] as const;
    for (const [workId, key, mark] of cases) {
      const showId = fixture.shows[key];
      // The show page: the Stats lists and the Details line read `getPublicShowGaps`, keyed by segment.
      const stat = (await showStats(db, showId)).get(workId);
      const gaps = await getPublicShowGaps(showId, db);
      // The song page: its rows, heard ones included, as the page reads them.
      const play = (await workPlays(db, workId, { anyKind: true, includeHeard: true })).find((one) => one.showId === showId && one.kind === "played");
      expect([stat?.mark, gaps.get(stat!.segmentId)?.mark, play?.mark], `${key}`).toEqual([mark, mark, mark]);
    }
  });
});

// One place tree (HSA-274, architecture 2.7): the admin and the public pages roll the counts up
// the same tree; they differ only in which shows the counting rule counts.
describe("places: one tree, one roll-up (HSA-274)", () => {
  it("admin and public counts differ only by the counting rule: the canceled show at the venue", async () => {
    const { country, city, venue } = fixture.places;
    const totals = (counts: Map<number, { total: number }>) => [venue, city, country].map((id) => counts.get(id)?.total);
    // Every show: early and canceled at the venue, fragment at the city.
    expect(totals(await placeCounts(db, "every"))).toEqual([2, 3, 3]);
    // The counted shows: the canceled show does not count.
    expect(totals(await placeCounts(db, "counted"))).toEqual([1, 2, 2]);

    // The surfaces read the same answers: the admin record page and the public place page.
    const admin = await getPlaceEditData(city, db);
    expect(admin?.showCount).toBe(3);
    const page = await getPublicPlacePage(fixture.citySlug, 1, db);
    expect([page?.totalShows, page?.directShows]).toEqual([2, 1]);
    expect(page?.children.map((child) => [child.id, child.shows])).toEqual([[venue, 1]]);
  });
});
