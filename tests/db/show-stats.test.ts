import { beforeAll, describe, expect, it } from "vitest";
import { showStats } from "@/lib/data/counting";
import { getPublicShowGaps } from "@/lib/data/public/show-details";
import { gapLine } from "@/lib/data/wording";
import { getPrisma } from "@/lib/db";
import { seedAgreement, type AgreementFixture } from "../support/agreement-seed";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, row } from "../support/show-builder";

// The gap of each counted song of one show (HSA-266, the design's module 2.11, "show stats"): the
// Details view reads `showStats`, never a count of its own. Invented data (the agreement fixture).

const db = getPrisma();
let fixture: AgreementFixture;
let soundcheckSegment: number;

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedAgreement();
  // A soundcheck segment of a work that is played nowhere else, in the last show.
  const soundcheck = await row("set_types", ["name", "displayName", "includeInStats"], [`soundcheck ${fixture.tag}`, "Soundcheck", false], false);
  const set = await addSet(fixture.shows.afterGap, soundcheck, 2);
  soundcheckSegment = await addSegment(set, "0001", { workId: fixture.works.medley });
});

describe("showStats", () => {
  it("gives a counted song its gap on its first segment, and a debut as a debut", async () => {
    const early = (await showStats(db, fixture.shows.early)).get(fixture.works.song);
    expect(early).toEqual({ segmentId: fixture.segments.earlyFirst, gap: 0, debut: false });
    const first = (await showStats(db, fixture.shows.yearOnly)).get(fixture.works.song);
    expect(first).toMatchObject({ gap: null, debut: true });
    const last = await showStats(db, fixture.shows.afterGap);
    expect(last.get(fixture.works.song)).toMatchObject({ gap: 3, debut: false });
    expect(last.get(fixture.works.later)).toMatchObject({ gap: null, debut: true });
  });

  it("gives a split song one row (the first segment), and no row for a later segment", async () => {
    const stats = await showStats(db, fixture.shows.early);
    const segments = [...stats.values()].map((stat) => stat.segmentId);
    expect(segments).toContain(fixture.segments.earlyFirst);
    expect(segments).not.toContain(fixture.segments.earlyReprise);
  });

  it("gives a fragment, a quote, a soundcheck row and a canceled show no gap", async () => {
    const fragment = await showStats(db, fixture.shows.fragment);
    expect(fragment.has(fixture.works.song)).toBe(false);
    expect(fragment.has(fixture.works.later)).toBe(false);
    expect(fragment.has(fixture.works.other)).toBe(true);
    // The quoted song is never played in the quoting show.
    expect((await showStats(db, fixture.shows.privateSet)).has(fixture.works.later)).toBe(false);
    const last = await showStats(db, fixture.shows.afterGap);
    expect([...last.values()].map((stat) => stat.segmentId)).not.toContain(soundcheckSegment);
    expect(last.has(fixture.works.medley)).toBe(false);
    expect((await showStats(db, fixture.shows.canceled)).size).toBe(0);
  });

  it("gives the page the same stats, keyed by segment, and the words of the Details line", async () => {
    const gaps = await getPublicShowGaps(fixture.shows.afterGap, db);
    const stat = (await showStats(db, fixture.shows.afterGap)).get(fixture.works.song)!;
    expect(gaps.get(stat.segmentId)).toEqual({ gap: 3, debut: false });
    expect(gapLine({ gap: 3, debut: false })).toBe("Gap: 3 shows");
    expect(gapLine({ gap: null, debut: true })).toBe("First time in the archive");
    expect(gapLine({ gap: null, debut: false })).toBeNull();
  });
});
