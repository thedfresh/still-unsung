import { describe, expect, it } from "vitest";
import type { ShowDeletePlan } from "@/lib/data/shows/delete-show";
import { sameDeleteReview } from "./delete-review";

const plan = (over: Partial<ShowDeletePlan> = {}): ShowDeletePlan => ({
  showId: 1,
  rev: 3,
  slug: "1980-11-14",
  name: "the show of 1980-11-14, Test Band, Test Radio",
  goes: ["2 sets", "3 rows"],
  stays: null,
  refusal: null,
  ...over,
});

describe("sameDeleteReview", () => {
  it("is true for two reads that say the same", () => {
    expect(sameDeleteReview(plan(), plan())).toBe(true);
  });
  it("is false when a count changed, as after a save of the draft", () => {
    expect(sameDeleteReview(plan(), plan({ goes: ["2 sets", "5 rows"] }))).toBe(false);
  });
  it("is false when a line was added or the show moved on or a refusal appeared", () => {
    expect(sameDeleteReview(plan(), plan({ goes: ["2 sets", "3 rows", "1 note"] }))).toBe(false);
    expect(sameDeleteReview(plan(), plan({ rev: 4 }))).toBe(false);
    expect(sameDeleteReview(plan(), plan({ refusal: "Cannot delete." }))).toBe(false);
  });
});
