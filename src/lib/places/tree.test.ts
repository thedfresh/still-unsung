import { describe, expect, it } from "vitest";
import { chainOf, insideOf, rollUp, spansOf, treeOf } from "./tree";

// Invented tree: country 1 › region 2 › city 3 › venues 4 and 5; city 6 in the region. Places 7
// and 8 sit inside each other (a loop the save refuses, rule 19), and place 9 sits inside 8.
const places = treeOf([
  { id: 1, parentId: null },
  { id: 2, parentId: 1 },
  { id: 3, parentId: 2 },
  { id: 4, parentId: 3 },
  { id: 5, parentId: 3 },
  { id: 6, parentId: 2 },
  { id: 7, parentId: 8 },
  { id: 8, parentId: 7 },
  { id: 9, parentId: 8 },
]);

describe("the place tree", () => {
  it("gives the chain nearest first, everything inside a place, and stops at a loop", () => {
    expect(chainOf(places.parents, 4)).toEqual({ ids: [3, 2, 1], loop: null });
    expect(chainOf(places.parents, 1)).toEqual({ ids: [], loop: null });
    expect(insideOf(places.children, 2).sort()).toEqual([2, 3, 4, 5, 6]);
    expect(insideOf(places.children, 4)).toEqual([4]);
    // A place in a loop: the walk comes back to the place itself.
    expect(chainOf(places.parents, 7)).toEqual({ ids: [8], loop: 7 });
    // A place below a loop: the walk stops at the loop and says where.
    expect(chainOf(places.parents, 9)).toEqual({ ids: [8, 7], loop: 8 });
    expect(insideOf(places.children, 7).sort()).toEqual([7, 8, 9]);
  });

  it("rolls the counts up: a place counts its own shows and the shows of every place inside it", () => {
    const counts = rollUp(new Map([[4, 3], [5, 1], [3, 2], [6, 4], [9, 1]]), places);
    expect([4, 3, 2, 1, 6].map((id) => counts.get(id))).toEqual([
      { direct: 3, total: 3 },
      { direct: 2, total: 6 },
      { direct: 0, total: 10 },
      { direct: 0, total: 10 },
      { direct: 4, total: 4 },
    ]);
    // A loop counts each place once.
    expect([9, 8, 7].map((id) => counts.get(id)?.total)).toEqual([1, 1, 1]);
  });

  it("rolls the first and last show up: a place's span covers the places inside it", () => {
    // Shows in the show order: 101 at venue 4, 102 at city 6, 103 at venue 5, 104 at venue 4.
    const spans = spansOf(
      [
        { showId: 101, placeId: 4 },
        { showId: 102, placeId: 6 },
        { showId: 103, placeId: 5 },
        { showId: 104, placeId: 4 },
      ],
      places,
    );
    expect(spans.get(4)).toEqual({ first: 101, last: 104, firstAt: 0, lastAt: 3 });
    expect(spans.get(5)).toEqual({ first: 103, last: 103, firstAt: 2, lastAt: 2 });
    expect(spans.get(3)).toEqual({ first: 101, last: 104, firstAt: 0, lastAt: 3 });
    expect(spans.get(6)).toEqual({ first: 102, last: 102, firstAt: 1, lastAt: 1 });
    expect(spans.get(1)).toEqual({ first: 101, last: 104, firstAt: 0, lastAt: 3 });
    // A place with no show inside it, and a place not in the tree, have no span.
    expect(spans.has(9)).toBe(false);
    expect(spansOf([{ showId: 105, placeId: 99 }], places).size).toBe(0);
  });
});
