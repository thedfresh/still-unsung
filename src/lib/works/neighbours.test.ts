import { describe, expect, it } from "vitest";
import type { SongInOrder } from "@/lib/data/counting";
import { neighboursOf, type NeighbourWork } from "./neighbours";

// The rows come from the counting module in reading order (`songsInOrder`); the order itself is
// tested on the database (tests/db/public-songs.test.ts, tests/db/agreement.test.ts).
let nextId = 1;

function row(workId: number | null, over: Partial<SongInOrder> = {}): SongInOrder {
  return { id: (nextId += 1), showId: 10, workId, counted: true, ...over };
}

function works(...list: [number, string, string | null, boolean?][]): Map<number, NeighbourWork> {
  return new Map(list.map(([id, title, slug, isPublic = true]) => [id, { id, title, slug, entity: { visibility: { isPublic } } }]));
}

describe("neighboursOf", () => {
  it("gives the songs on each side, with a link when the song has a page", () => {
    const rows = [row(1), row(2, { id: 50 }), row(3)];
    const out = neighboursOf(rows, works([1, "Alpha", "alpha"], [3, "Gamma", null]), [{ showId: 10, segmentId: 50, workId: 2 }]);
    expect(out.get(50)).toEqual({ before: { title: "Alpha", href: "/songs/alpha" }, after: { title: "Gamma", href: null } });
  });

  it("skips a song with no work and a reprise of the same song; hides a private work's title", () => {
    const rows = [row(1), row(null), row(2, { id: 60 }), row(2), row(5)];
    const out = neighboursOf(rows, works([1, "Hidden", "hidden", false], [5, "Epsilon", null]), [{ showId: 10, segmentId: 60, workId: 2 }]);
    expect(out.get(60)).toEqual({ before: { title: "Title not public", href: null }, after: { title: "Epsilon", href: null } });
  });

  it("places a fragment or quote row's own segment, which is not counted, and never takes it as a neighbour", () => {
    const rows = [row(1), row(7, { id: 70, counted: false }), row(8, { counted: false }), row(3)];
    const out = neighboursOf(rows, works([1, "Before", null], [3, "After", null]), [{ showId: 10, segmentId: 70, workId: 2 }]);
    expect(out.get(70)).toEqual({ before: { title: "Before", href: null }, after: { title: "After", href: null } });
  });

  it("keeps each show apart", () => {
    const rows = [row(1, { showId: 11 }), row(2, { id: 80 }), row(3, { showId: 12 })];
    expect(neighboursOf(rows, works([1, "A", null], [3, "C", null]), [{ showId: 10, segmentId: 80, workId: 2 }]).get(80)).toEqual({ before: null, after: null });
  });

  it("gives no neighbours for a segment it cannot place", () => {
    expect(neighboursOf([], new Map(), [{ showId: 10, segmentId: 99, workId: 1 }]).get(99)).toEqual({ before: null, after: null });
  });
});
