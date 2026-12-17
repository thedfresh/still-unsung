import { beforeAll, describe, expect, it } from "vitest";
import { BUSTOUT_GAP } from "@/lib/counting";
import { showStats, workPlays } from "@/lib/data/counting";
import { getPublicSegmentDetails, getPublicShowGaps } from "@/lib/data/public/show-details";
import { getPublicShow } from "@/lib/data/public/show";
import { ONLY_LABEL, gapLine } from "@/lib/data/wording";
import { getPrisma } from "@/lib/db";
import { buildDetailsRows } from "@/lib/shows/details";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { buildShowStats } from "@/lib/shows/show-stats";
import { seedAgreement, type AgreementFixture } from "../support/agreement-seed";
import { resetDatabase } from "../support/reset-database";
import { addSegment, addSet, addShow, entity, row, songWorkKind } from "../support/show-builder";

// The gap of each counted song of one show (HSA-266, the design's module 2.11, "show stats"): the
// Details view reads `showStats`, never a count of its own. Invented data (the agreement fixture).

const db = getPrisma();
let fixture: AgreementFixture;
let soundcheckSegment: number;
// The comeback rows: BUSTOUT_GAP - 1 filler shows, then the song (gap 99), then the other work (gap 100).
let comeback: { song: number; later: number };
// A work played once, in the `comeback.later` show.
let once: number;
// A work played twice at one show (two segments), in a show of its own.
let twice: { work: number; show: number; segments: number[] };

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
  const make = async (slug: string, year: number, workId: number, month?: number) => {
    const id = await addShow({ slug: `${slug}-${fixture.tag}`, year, month });
    await addSegment(await addSet(id, main), "0001", { workId });
    return id;
  };
  // Twelve filler shows a year from 1980, so they all fall before the comeback shows of 2030.
  for (let i = 0; i < BUSTOUT_GAP - 1; i += 1) await make(`filler-${i}`, 1980 + Math.floor(i / 12), fixture.works.other, (i % 12) + 1);
  comeback = { song: await make("comeback-song", 2030, fixture.works.song), later: await make("comeback-later", 2031, fixture.works.later) };

  // A song played once: in the last show, after "later" (its final play and a comeback).
  once = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [once, `Once Song ${fixture.tag}`, `once-song-${fixture.tag}`, await songWorkKind()]);
  await addSegment(await addSet(comeback.later, main, 2), "0001", { workId: once });

  // A song played twice at one show, in two segments of one set: its only show.
  const twiceWork = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [twiceWork, `Twice Song ${fixture.tag}`, `twice-song-${fixture.tag}`, await songWorkKind()]);
  const twiceShow = await addShow({ slug: `twice-show-${fixture.tag}`, year: 2032 });
  const twiceSet = await addSet(twiceShow, main);
  twice = { work: twiceWork, show: twiceShow, segments: [await addSegment(twiceSet, "0001", { workId: twiceWork }), await addSegment(twiceSet, "0002", { workId: twiceWork })] };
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
    expect(early).toEqual({ segmentId: fixture.segments.earlyFirst, gap: 0, debut: false, mark: null, bustout: false, counts: expect.any(Array) });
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
    expect(gaps.get(stat.segmentId)).toEqual({ gap: 3, debut: false, mark: null, bustout: false, counts: stat.counts });
    expect(gapLine({ gap: 3, debut: false, mark: null })).toBe("3");
    expect(gapLine({ gap: 3, debut: false, mark: "final" })).toBe("3");
    expect(gapLine({ gap: 0, debut: false, mark: null })).toBe("0");
    expect(gapLine({ gap: null, debut: true, mark: "first" })).toBe("First documented performance");
    expect(gapLine({ gap: null, debut: true, mark: "only" })).toBe("Only documented performance");
    expect(gapLine({ gap: null, debut: false, mark: null })).toBeNull();
  });

  it("marks each play only, first or final, and Firsts and lasts lists the counts: a once-played song is only", async () => {
    // The once-played song is only; "later" ends here, after a gap of BUSTOUT_GAP: final and a comeback.
    const last = await showStats(db, comeback.later);
    expect(last.get(once)).toMatchObject({ debut: true, mark: "only", bustout: false, counts: [{ kind: "only" }] });
    expect(last.get(fixture.works.later)).toMatchObject({ mark: "final", bustout: true });
    expect((await showStats(db, fixture.shows.afterGap)).get(fixture.works.later)).toMatchObject({ mark: "first" });
    expect((await showStats(db, comeback.song)).get(fixture.works.song)).toMatchObject({ mark: "final", bustout: false });
    expect((await showStats(db, fixture.shows.early)).get(fixture.works.song)?.mark).toBeNull();

    // The Complete view's list, through the page's own reads: it lists, it never decides.
    const show = (await getPublicShow(`comeback-later-${fixture.tag}`, db))!;
    const stats = buildShowStats(buildShowSetlist(show.sets).sets, await getPublicShowGaps(show.id, db));
    const lines = Object.fromEntries(stats.map((song) => [song.title, song.counts]));
    expect(lines[`Once Song ${fixture.tag}`]).toEqual([{ kind: "only" }]);
    expect(lines[`Agreement Later ${fixture.tag}`]).toEqual([{ kind: "last" }, { kind: "return", gap: BUSTOUT_GAP }]);
  });

  it("counts a play by its place among the song's plays: the first of two is first, with no return", async () => {
    // "later" is played twice: at the afterGap show, then at comeback.later.
    expect(await workPlays(db, fixture.works.later)).toHaveLength(2);
    expect((await showStats(db, fixture.shows.afterGap)).get(fixture.works.later)?.counts).toEqual([{ kind: "first" }]);
    // An ordinary play of a song played at many shows has no count.
    expect((await showStats(db, fixture.shows.early)).get(fixture.works.song)?.counts).toEqual([]);
  });

  it("marks a song played twice at one show only, with the gap line on the first segment alone", async () => {
    const stat = (await showStats(db, twice.show)).get(twice.work);
    expect(stat).toMatchObject({ segmentId: twice.segments[0], debut: true, mark: "only", bustout: false });
    const show = (await getPublicShow(`twice-show-${fixture.tag}`, db))!;
    const gaps = await getPublicShowGaps(show.id, db);
    expect([...gaps.keys()]).toContain(twice.segments[0]);
    expect(gaps.has(twice.segments[1])).toBe(false);
    const stats = buildShowStats(buildShowSetlist(show.sets).sets, gaps);
    expect(stats.map((song) => [song.title, song.counts])).toEqual([[`Twice Song ${fixture.tag}`, [{ kind: "only" }]]]);
    const rows = buildDetailsRows(show.sets, await getPublicSegmentDetails(show.sets, db), gaps).flatMap((set) => set.rows);
    expect(rows.map((one) => one.gap)).toEqual([ONLY_LABEL, null]);
  });

  it("says Only documented performance on the Details row of a once-played song, on a real show", async () => {
    const show = (await getPublicShow(`comeback-later-${fixture.tag}`, db))!;
    const details = await getPublicSegmentDetails(show.sets, db);
    const rows = buildDetailsRows(show.sets, details, await getPublicShowGaps(show.id, db)).flatMap((set) => set.rows);
    expect(rows.find((one) => one.title === `Once Song ${fixture.tag}`)?.gap).toBe("Only documented performance");
    expect(rows.find((one) => one.title === `Agreement Later ${fixture.tag}`)?.gap).toBe(String(BUSTOUT_GAP));
  });
});
