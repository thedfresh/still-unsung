import { describe, expect, it } from "vitest";
import { BUSTOUT_GAP, RARE_PLAYS, isBustout, playCounts } from "@/lib/counting";
import { set, song } from "@/lib/shows/test-objects";
import { buildShowSetlist } from "./setlist";
import { buildShowStats, hasShowStats, type SongFacts } from "./show-stats";

describe("isBustout", () => {
  it("starts at the user's threshold of 100 shows, and a debut (no gap) is never a comeback", () => {
    expect(BUSTOUT_GAP).toBe(100);
    expect([isBustout(99), isBustout(100), isBustout(300), isBustout(null)]).toEqual([false, true, true, false]);
  });
});

describe("playCounts", () => {
  it("counts the only, first and last play, and every play of a song at 3 shows or fewer", () => {
    expect(RARE_PLAYS).toBe(3);
    expect(playCounts({ number: 1, plays: 1, gap: null })).toEqual([{ kind: "only" }]);
    expect(playCounts({ number: 1, plays: 9, gap: null })).toEqual([{ kind: "first" }]);
    expect(playCounts({ number: 9, plays: 9, gap: 4 })).toEqual([{ kind: "last" }]);
    expect(playCounts({ number: 2, plays: 3, gap: 4 })).toEqual([{ kind: "number", number: 2 }]);
  });

  it("gives an ordinary play no count, and a return after 100 shows its gap", () => {
    expect(playCounts({ number: 2, plays: 4, gap: 4 })).toEqual([]);
    expect(playCounts({ number: 2, plays: 4, gap: 112 })).toEqual([{ kind: "return", gap: 112 }]);
    expect(playCounts({ number: 4, plays: 4, gap: 100 })).toEqual([{ kind: "last" }, { kind: "return", gap: 100 }]);
  });
});

describe("buildShowStats", () => {
  const a = song(1, "Alpha");
  const b = song(2, "Beta");
  const c = song(3, "Gamma");
  const setlist = buildShowSetlist([set([a, b]), set([c])]);
  const facts = (counts: SongFacts["counts"]): SongFacts => ({ gap: null, mark: null, bustout: false, counts });

  it("lists the songs with a count in setlist order, each with its counts", () => {
    const stats = buildShowStats(
      setlist.sets,
      new Map<number, SongFacts>([
        [c.id, facts([{ kind: "last" }, { kind: "return", gap: 112 }])],
        [a.id, facts([{ kind: "first" }])],
        [b.id, facts([])],
      ]),
    );
    expect(stats.map((one) => [one.title, one.counts.length])).toEqual([["Alpha", 1], ["Gamma", 2]]);
    expect(hasShowStats(stats)).toBe(true);
  });

  it("is empty when no song has a count", () => {
    const stats = buildShowStats(setlist.sets, new Map<number, SongFacts>([[a.id, facts([])]]));
    expect(hasShowStats(stats)).toBe(false);
  });
});
