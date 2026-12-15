import { describe, expect, it } from "vitest";
import { shownPlaceName, SHOWN_PLACE_NAME } from "./shown-place-name";
import { placeNamesNote } from "@/lib/data/wording/places";

// HSA-537: the Names card's note says which name the site shows. It reads the one order rule, so a
// change to the rule changes the note, and this test fails if the two part.

describe("the name of a place the site shows", () => {
  const names = ["Invented Hall", "Invented Arena", "Invented Dome"];

  it("is the latest name, the last by position (item 81)", () => {
    expect(shownPlaceName(names)).toBe("Invented Dome");
    expect(shownPlaceName([])).toBeUndefined();
  });

  it("is the one the Names card's note names", () => {
    const end = names.indexOf(shownPlaceName(names)!) === 0 ? "first" : "last";
    expect(SHOWN_PLACE_NAME).toBe(end);
    expect(placeNamesNote()).toBe(`${end} public one is the name on the site`);
  });
});
