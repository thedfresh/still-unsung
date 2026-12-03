import { describe, expect, it } from "vitest";
import { markPlays } from "./play-marks";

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

  it("marks a fragment heard before the debut as the first heard", () => {
    const marked = markPlays([row(10, false), row(12, true)], PLACES);
    expect(marked.map((one) => [one.firstHeard, one.debut, one.gap])).toEqual([[true, false, null], [false, true, null]]);
  });

  it("marks nothing for a work with no rows", () => {
    expect(markPlays([], PLACES)).toEqual([]);
  });
});
