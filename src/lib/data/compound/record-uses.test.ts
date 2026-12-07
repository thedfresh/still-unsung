import { describe, expect, it } from "vitest";
import { PARTS } from "./parts";
import { alwaysGone, DELETE_WITH_PARTS_TYPES, placeOf } from "./record-uses";
import { referrersOf } from "./referrers";
import { hasBlockWords } from "@/lib/data/wording/record-delete";

// HSA-402: no blocker of a record's delete reads "Credit #123". Every link that can block the
// delete of a work, person, band, place or source, or of a part of one, has its own words and a
// way to name where the blocking row is. A new link in the schema fails here until it has both.

/** Every type the delete of a root can take, all the way down. */
function typesOf(root: string): Set<string> {
  const found = new Set([root]);
  const queue = [root];
  while (queue.length > 0) {
    for (const [model] of PARTS[queue.pop()!] ?? []) {
      if (!found.has(model)) {
        found.add(model);
        queue.push(model);
      }
    }
  }
  return found;
}

describe("what blocks a record's delete is named in plain words", () => {
  for (const root of DELETE_WITH_PARTS_TYPES) {
    it(`${root}: every link that can block has its words and a place`, () => {
      const links: string[] = [];
      const unplaced: string[] = [];
      for (const type of typesOf(root)) {
        for (const [model, fields] of referrersOf(type)) {
          for (const field of fields) {
            if (alwaysGone(type, model, field)) continue;
            if (!hasBlockWords(`${model}.${field}`)) links.push(`${model}.${field}`);
            if (placeOf(model) === null) unplaced.push(model);
          }
        }
      }
      expect(links).toEqual([]);
      expect(unplaced).toEqual([]);
    });
  }
});
