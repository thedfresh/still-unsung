import { beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db";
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
  });
});

// One answer per count, the same on every surface. Today the pages still count in their own
// queries and disagree (HSA-267); the foundation tickets fill these in.
describe("every surface agrees", () => {
  it.todo("times the song was played: song list, song page, show list song filter, show pages, admin");
  it.todo("the song's first and last show, and the gaps: song page and show list order");
  it.todo("a reprise counts once per show; a medley's part counts; a fragment does not");
  it.todo("a private segment and a canceled show count nowhere");
  it.todo("the early show sorts before the late show, and the year-only show first in 1979");
});
