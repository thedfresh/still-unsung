import { describe, expect, it } from "vitest";
import { neighboursOf, type OrderSegment } from "./neighbours";

let nextId = 1;

function seg(over: Partial<OrderSegment> & { workId: number | null; key: string }, title?: string, slug: string | null = null, isPublicWork = true): OrderSegment {
  const id = over.id ?? (nextId += 1);
  return {
    id,
    setId: 1,
    sortKey: over.key,
    entity: { isPublic: true },
    set: { showId: 10, position: 1 },
    work: over.workId === null ? null : { title: title ?? `Song ${over.workId}`, slug, entity: { isPublic: isPublicWork } },
    ...over,
  };
}

describe("neighboursOf", () => {
  it("gives the songs on each side, with a link when the song has a page", () => {
    const rows = [seg({ workId: 1, key: "a" }, "Alpha", "alpha"), seg({ id: 50, workId: 2, key: "b" }), seg({ workId: 3, key: "c" }, "Gamma")];
    const out = neighboursOf(rows, [{ showId: 10, segmentId: 50, workId: 2 }]);
    expect(out.get(50)).toEqual({ before: { title: "Alpha", href: "/songs/alpha" }, after: { title: "Gamma", href: null } });
  });

  it("skips talk, private segments and a reprise of the same song; hides a private work's title", () => {
    const rows = [
      seg({ workId: 1, key: "a" }, "Hidden", "hidden", false),
      seg({ workId: null, key: "b" }),
      seg({ id: 60, workId: 2, key: "c" }),
      seg({ workId: 2, key: "d" }),
      seg({ workId: 4, key: "e", entity: { isPublic: false } }, "Secret"),
      seg({ workId: 5, key: "f" }, "Epsilon"),
    ];
    const out = neighboursOf(rows, [{ showId: 10, segmentId: 60, workId: 2 }]);
    expect(out.get(60)).toEqual({ before: { title: "Title not public", href: null }, after: { title: "Epsilon", href: null } });
  });

  it("reads sets in order and crosses from one set to the next", () => {
    const rows = [
      seg({ workId: 7, key: "a", setId: 2, set: { showId: 10, position: 2 } }, "Encore song"),
      seg({ id: 70, workId: 6, key: "z", setId: 1, set: { showId: 10, position: 1 } }),
    ];
    expect(neighboursOf(rows, [{ showId: 10, segmentId: 70, workId: 6 }]).get(70)).toEqual({ before: null, after: { title: "Encore song", href: null } });
  });

  it("skips a reprise of the same song and a private segment", () => {
    const rows = [
      seg({ workId: 1, key: "a" }, "Before"),
      seg({ id: 80, workId: 8, key: "b" }, "Song"),
      seg({ workId: 8, key: "c" }, "Song"),
      seg({ workId: 12, key: "d", entity: { isPublic: false } }, "Private"),
      seg({ workId: 11, key: "e" }, "After"),
    ];
    const out = neighboursOf(rows, [{ showId: 10, segmentId: 80, workId: 8 }]);
    expect(out.get(80)).toEqual({ before: { title: "Before", href: null }, after: { title: "After", href: null } });
  });

  it("gives no neighbours for a segment it cannot place", () => {
    expect(neighboursOf([], [{ showId: 10, segmentId: 99, workId: 1 }]).get(99)).toEqual({ before: null, after: null });
  });
});
