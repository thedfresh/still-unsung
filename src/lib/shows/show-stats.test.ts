import { describe, expect, it } from "vitest";
import { BUSTOUT_GAP, isBustout } from "@/lib/counting";
import { set, song } from "@/lib/shows/test-objects";
import { buildShowSetlist } from "./setlist";
import { buildShowStats, hasShowStats, type SongFacts } from "./show-stats";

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

  it("lists the firsts and the comebacks in setlist order, with the gap of a comeback", () => {
    const stats = buildShowStats(
      setlist.sets,
      new Map<number, SongFacts>([
        [c.id, { gap: 61, mark: null, bustout: true }],
        [a.id, { gap: null, mark: "first", bustout: false }],
        [b.id, { gap: 3, mark: null, bustout: false }],
      ]),
    );
    expect(stats.firsts.map((one) => one.title)).toEqual(["Alpha"]);
    expect(stats.comebacks.map((one) => [one.title, one.gap])).toEqual([["Gamma", 61]]);
    expect([stats.onlys, stats.finals]).toEqual([[], []]);
    expect(hasShowStats(stats)).toBe(true);
  });

  it("groups by the counting module's mark: only, final, and a final comeback in both lists", () => {
    const stats = buildShowStats(
      setlist.sets,
      new Map<number, SongFacts>([
        [c.id, { gap: 70, mark: "final", bustout: true }],
        [b.id, { gap: 2, mark: "final", bustout: false }],
        [a.id, { gap: null, mark: "only", bustout: false }],
      ]),
    );
    expect(stats.onlys.map((one) => one.title)).toEqual(["Alpha"]);
    expect(stats.firsts).toEqual([]);
    expect(stats.finals.map((one) => one.title)).toEqual(["Beta", "Gamma"]);
    expect(stats.comebacks.map((one) => one.title)).toEqual(["Gamma"]);
  });

  it("is empty when no song has a mark or is a comeback", () => {
    const stats = buildShowStats(setlist.sets, new Map<number, SongFacts>([[a.id, { gap: 2, mark: null, bustout: false }]]));
    expect(hasShowStats(stats)).toBe(false);
  });
});
