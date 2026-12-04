import { beforeAll, describe, expect, it } from "vitest";
import { BUSTOUT_GAP } from "@/lib/counting";
import { showStats, workPlays } from "@/lib/data/counting";
import { getPublicShowGaps } from "@/lib/data/public/show-details";
import { gapLine } from "@/lib/data/wording";
import { getPrisma } from "@/lib/db";
import { seedAgreement, type AgreementFixture } from "../support/agreement-seed";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, row } from "../support/show-builder";

// The gap of each counted song of one show (HSA-266, the design's module 2.11, "show stats"): the
// Details view reads `showStats`, never a count of its own. Invented data (the agreement fixture).

const db = getPrisma();
let fixture: AgreementFixture;
let soundcheckSegment: number;
// The comeback rows: 49 filler shows, then the song (gap 49), then the other work (gap 50).
let comeback: { song: number; later: number };

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedAgreement();
  // A soundcheck segment of a work that is played nowhere else, in the last show.
  const soundcheck = await row("set_types", ["name", "displayName", "includeInStats"], [`soundcheck ${fixture.tag}`, "Soundcheck", false], false);
  const set = await addSet(fixture.shows.afterGap, soundcheck, 2);
  soundcheckSegment = await addSegment(set, "0001", { workId: fixture.works.medley });

  // Counted shows after the last show of the fixture, so the gaps are exact: between the last play
  // of "later" (the afterGap show) and the play below lie 49 filler shows and the show of the song.
  const main = await row("set_types", ["name", "displayName", "includeInStats"], [`main ${fixture.tag}`, "Main", true], false);
  const make = async (slug: string, year: number, workId: number) => {
    const id = await addShow({ slug: `${slug}-${fixture.tag}`, year });
    await addSegment(await addSet(id, main), "0001", { workId });
    return id;
  };
  for (let i = 0; i < BUSTOUT_GAP - 1; i += 1) await make(`filler-${i}`, 1980 + i, fixture.works.other);
  comeback = { song: await make("comeback-song", 2030, fixture.works.song), later: await make("comeback-later", 2031, fixture.works.later) };
});

describe("showStats", () => {
  it("flags a comeback at a gap of BUSTOUT_GAP shows, and not one show fewer; a debut is never one", async () => {
    const song = (await showStats(db, comeback.song)).get(fixture.works.song);
    expect(song).toMatchObject({ gap: BUSTOUT_GAP - 1, debut: false, bustout: false });
    const later = (await showStats(db, comeback.later)).get(fixture.works.later);
    expect(later).toMatchObject({ gap: BUSTOUT_GAP, debut: false, bustout: true });
    // The same gap as the song page's rows (workPlays); the flag is on no ordinary row.
    const play = (await workPlays(db, fixture.works.later)).find((one) => one.showId === comeback.later);
    expect(later?.gap).toBe(play?.gap);
    expect((await showStats(db, fixture.shows.yearOnly)).get(fixture.works.song)).toMatchObject({ debut: true, bustout: false });
    expect((await showStats(db, fixture.shows.afterGap)).get(fixture.works.song)).toMatchObject({ gap: 3, bustout: false });
  });

  it("gives a counted song its gap on its first segment, and a debut as a debut", async () => {
    const early = (await showStats(db, fixture.shows.early)).get(fixture.works.song);
    expect(early).toEqual({ segmentId: fixture.segments.earlyFirst, gap: 0, debut: false, bustout: false });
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
    expect(gaps.get(stat.segmentId)).toEqual({ gap: 3, debut: false, bustout: false });
    expect(gapLine({ gap: 3, debut: false })).toBe("Gap: 3 shows");
    expect(gapLine({ gap: null, debut: true })).toBe("First time in the archive");
    expect(gapLine({ gap: null, debut: false })).toBeNull();
  });
});
