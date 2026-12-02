import { beforeAll, describe, expect, it } from "vitest";
import { getPublicShow } from "@/lib/data/public/show";
import { listPublicShows } from "@/lib/data/public/show-list";
import type { PublicSegment } from "@/lib/data/public/show-types";
import { getPublicWorkPerformances } from "@/lib/data/public/work-performances";
import { getPrisma } from "@/lib/db";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { seedAgreement, type AgreementFixture } from "../support/agreement-seed";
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
      select: { id: true, dateYear: true, dateMonth: true, dateDay: true, orderOnDate: true, status: true },
    });
    const byId = new Map(shows.map((s) => [s.id, s]));
    const yearOnly = byId.get(fixture.shows.yearOnly)!;
    expect([yearOnly.dateYear, yearOnly.dateMonth, yearOnly.dateDay]).toEqual([1979, null, null]);

    const early = byId.get(fixture.shows.early)!;
    const late = byId.get(fixture.shows.late)!;
    expect([early.dateYear, early.dateMonth, early.dateDay]).toEqual([late.dateYear, late.dateMonth, late.dateDay]);
    expect([early.orderOnDate, late.orderOnDate]).toEqual([1, 2]);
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

// One answer per count, the same on every surface. Today the pages still count in their own
// queries and disagree (HSA-267); the foundation tickets fill these in.
describe("every surface agrees", () => {
  it.todo("times the song was played: song list, song page, show list song filter, show pages, admin");
  it.todo("the song's first and last show, and the gaps: song page and show list order");
  it.todo("a reprise counts once per show; a medley's part counts; a fragment does not");
  it.todo("a canceled show counts nowhere");
  it.todo("the early show sorts before the late show, and the year-only show first in 1979");
});
