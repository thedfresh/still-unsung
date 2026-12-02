import { describe, expect, it } from "vitest";
import { gapsOf, neighboursOf, type OrderSegment } from "./neighbours";

let nextId = 1;

function seg(over: Partial<OrderSegment> & { workId: number | null; key: string }, title?: string, slug: string | null = null, isPublicWork = true): OrderSegment {
  const id = over.id ?? (nextId += 1);
  return {
    id,
    setId: 1,
    parentId: null,
    sortKey: over.key,
    entity: { visibility: { isPublic: true } },
    set: { showId: 10, position: 1 },
    work: over.workId === null ? null : { title: title ?? `Song ${over.workId}`, slug, entity: { visibility: { isPublic: isPublicWork } } },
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
      seg({ workId: 4, key: "e", entity: { visibility: { isPublic: false } } }, "Secret"),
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

  it("treats a suite's parts as the songs and gives a suite the songs around all its parts", () => {
    const rows = [
      seg({ workId: 1, key: "a" }, "Before"),
      seg({ id: 80, workId: 8, key: "b" }, "Suite"),
      seg({ workId: 9, key: "a", parentId: 80 }, "Part one"),
      seg({ workId: 10, key: "b", parentId: 80 }, "Part two"),
      seg({ workId: 11, key: "c" }, "After"),
    ];
    const out = neighboursOf(rows, [
      { showId: 10, segmentId: 80, workId: 8 },
    ]);
    expect(out.get(80)).toEqual({ before: { title: "Before", href: null }, after: { title: "After", href: null } });
  });

  it("gives no neighbours for a segment it cannot place", () => {
    expect(neighboursOf([], [{ showId: 10, segmentId: 99, workId: 1 }]).get(99)).toEqual({ before: null, after: null });
  });
});

describe("gapsOf", () => {
  it("counts the counted shows in between; the first time has no gap", () => {
    const order = [1, 2, 3, 4, 5, 6];
    const gaps = gapsOf(order, [5, 1, 2]);
    expect(gaps.get(1)).toBeNull();
    expect(gaps.get(2)).toBe(0);
    expect(gaps.get(5)).toBe(2);
  });

  it("gives null to a show missing from the order", () => {
    expect(gapsOf([1, 2], [3]).get(3)).toBeNull();
  });
});
