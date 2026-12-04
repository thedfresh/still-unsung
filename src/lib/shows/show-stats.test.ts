import { describe, expect, it } from "vitest";
import { BUSTOUT_GAP, isBustout } from "@/lib/counting";
import { set, song } from "@/lib/shows/test-objects";
import { buildShowSetlist } from "./setlist";
import { buildShowStats, hasShowStats } from "./show-stats";

describe("isBustout", () => {
  it("starts at the one threshold, and a debut (no gap) is never a comeback", () => {
    expect(BUSTOUT_GAP).toBe(50);
    expect([isBustout(49), isBustout(50), isBustout(300), isBustout(null)]).toEqual([false, true, true, false]);
  });
});

describe("buildShowStats", () => {
  const a = song(1, "Alpha");
  const b = song(2, "Beta");
  const c = song(3, "Gamma");
  const setlist = buildShowSetlist([set([a, b]), set([c])]);

  it("lists the debuts and the comebacks in setlist order, with the gap of a comeback", () => {
    const stats = buildShowStats(
      setlist.sets,
      new Map([
        [c.id, { gap: 61, debut: false, bustout: true }],
        [a.id, { gap: null, debut: true, bustout: false }],
        [b.id, { gap: 3, debut: false, bustout: false }],
      ]),
    );
    expect(stats.debuts.map((one) => one.title)).toEqual(["Alpha"]);
    expect(stats.comebacks.map((one) => [one.title, one.gap])).toEqual([["Gamma", 61]]);
    expect(hasShowStats(stats)).toBe(true);
  });

  it("is empty when no song is a debut or a comeback", () => {
    const stats = buildShowStats(setlist.sets, new Map([[a.id, { gap: 2, debut: false, bustout: false }]]));
    expect(hasShowStats(stats)).toBe(false);
  });
});
