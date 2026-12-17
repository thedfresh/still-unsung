import { describe, expect, it } from "vitest";
import { BUSTOUT_GAP, isBustout, longestGap, markPlays, playMark } from "./play-marks";

// The rows are in the show order. The play index gives the place of each show that has a counted play.
const PLACES = new Map([[10, 0], [11, 1], [12, 2], [13, 3], [14, 4]]);
const row = (showId: number, countedPlay: boolean, countedHeard = true) => ({ showId, countedPlay, countedHeard });

describe("markPlays", () => {
  it("finds the gap, the debut, the last play and the first heard", () => {
    const marked = markPlays([row(10, true), row(11, true), row(14, true)], PLACES);
    expect(marked.map((one) => one.gap)).toEqual([null, 0, 2]);
    expect(marked.map((one) => one.debut)).toEqual([true, false, false]);
    expect(marked.map((one) => one.lastPlay)).toEqual([false, false, true]);
    expect(marked.map((one) => one.firstHeard)).toEqual([true, false, false]);
  });

  it("gives a fragment no gap and lets it leave the next gap alone", () => {
    const marked = markPlays([row(10, true), row(11, false), row(13, true)], PLACES);
    expect(marked.map((one) => one.gap)).toEqual([null, null, 2]);
    expect(marked.map((one) => one.debut)).toEqual([true, false, false]);
  });
});

describe("playMark", () => {
  const marks = (rows: ReturnType<typeof row>[], places: ReadonlyMap<number, number> = PLACES) => markPlays(rows, places).map((one) => one.mark);

  it("marks a song played once as only, never first or final", () => {
    expect(marks([row(12, true)])).toEqual(["only"]);
    expect(playMark({ debut: true, lastPlay: true })).toBe("only");
  });

  it("marks a song played twice first, then final, and a play between them with no mark", () => {
    expect(marks([row(10, true), row(13, true)])).toEqual(["first", "final"]);
    expect(marks([row(10, true), row(11, true), row(13, true)])).toEqual(["first", null, "final"]);
  });

  it("never lets a fragment move the marks", () => {
    // A fragment before the one play, and one after it: the play is still the only play.
    expect(marks([row(10, false), row(12, true), row(14, false)])).toEqual([null, "only", null]);
    expect(marks([row(10, true), row(11, false), row(13, true), row(14, false)])).toEqual(["first", null, "final", null]);
  });

  it("marks a final play after a gap of BUSTOUT_GAP or more as a comeback too; an only play is never one", () => {
    const places = new Map([[1, 0], [2, BUSTOUT_GAP + 1]]);
    const marked = markPlays([row(1, true), row(2, true)], places);
    expect(marked.map((one) => [one.mark, isBustout(one.gap)])).toEqual([["first", false], ["final", true]]);
    const once = markPlays([row(2, true)], places)[0];
    expect([once.mark, isBustout(once.gap)]).toEqual(["only", false]);
  });
});

describe("longestGap", () => {
  it("finds the longest gap and the show that ends it; the earliest wins a tie", () => {
    const marked = markPlays([row(10, true), row(12, true), row(13, true), row(14, false)], PLACES);
    expect(longestGap(marked)).toEqual({ gap: 1, fromShowId: 10, showId: 12 });
    expect(longestGap(markPlays([row(10, true), row(11, true), row(14, true)], PLACES))).toEqual({ gap: 2, fromShowId: 11, showId: 14 });
  });

  it("gives the earlier gap when two gaps are equal", () => {
    // Shows 11 and 13 hold other songs: the gaps before shows 12 and 14 are both 1.
    const marked = markPlays([row(10, true), row(12, true), row(14, true)], PLACES);
    expect(marked.map((one) => one.gap)).toEqual([null, 1, 1]);
    expect(longestGap(marked)).toEqual({ gap: 1, fromShowId: 10, showId: 12 });
  });

  it("is null for a song played once, or only heard", () => {
    expect(longestGap(markPlays([row(12, true)], PLACES))).toBeNull();
    expect(longestGap(markPlays([row(12, false)], PLACES))).toBeNull();
  });
});
