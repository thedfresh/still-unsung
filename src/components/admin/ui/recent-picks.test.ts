import { beforeEach, describe, expect, it } from "vitest";
import { forgetPicks, recentFirst, rememberPick } from "@/components/admin/ui/recent-picks";

// HSA-504: the picker lists lately picked records first.

const matches = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];

beforeEach(forgetPicks);

describe("recentFirst", () => {
  it("keeps the order when nothing was picked", () => {
    expect(recentFirst("person", matches)).toEqual(matches);
  });

  it("puts the latest pick first, then the one before, then the rest in their order", () => {
    rememberPick("person", 3);
    rememberPick("person", 2);
    expect(recentFirst("person", matches).map((m) => m.id)).toEqual([2, 3, 1, 4]);
  });

  it("keeps each kind apart, and forgets a record that is not stored yet", () => {
    rememberPick("place", 4);
    rememberPick("person", -1);
    expect(recentFirst("person", matches)).toEqual(matches);
  });

  it("moves a record that is picked again to the front", () => {
    rememberPick("person", 3);
    rememberPick("person", 2);
    rememberPick("person", 3);
    expect(recentFirst("person", matches).map((m) => m.id)).toEqual([3, 2, 1, 4]);
  });
});
