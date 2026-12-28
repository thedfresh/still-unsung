import { describe, expect, it } from "vitest";
import type { Found } from "@/lib/data/search";
import { foundSomething, isEmptyFound } from "./search-results";

describe("what a search found, for the traffic count (HSA-54)", () => {
  it("says a date with no show found nothing, though its page has something to say", () => {
    const found = { date: { words: "July 1978", href: "/shows/1978-07" }, groups: [], events: [], shows: [] } as unknown as Found;
    expect(isEmptyFound(found)).toBe(false);
    expect(foundSomething(found)).toBe(false);
  });
});
