import { describe, expect, it } from "vitest";
import { isMarkedMainName, mainPlaceName, mainPlaceNameOf } from "./main-place-name";

// Item 194 (HSA-549): the curator marks a place's main name; with no mark, the latest name is it.

const names = [
  { id: 11, name: "Invented Cellar Hall" },
  { id: 12, name: "Invented Cellar" },
  { id: 13, name: "Invented Door" },
];

describe("the main name of a place", () => {
  it("is the latest name, the last by position, when no name is marked", () => {
    expect(mainPlaceName(names, null)?.name).toBe("Invented Door");
    expect(mainPlaceName(names, undefined)?.name).toBe("Invented Door");
    expect(isMarkedMainName(names, null)).toBe(false);
  });

  it("is the marked name, even when a later name exists", () => {
    expect(mainPlaceName(names, 11)?.name).toBe("Invented Cellar Hall");
    expect(mainPlaceNameOf({ mainNameId: 12, names })).toBe("Invented Cellar");
    expect(isMarkedMainName(names, 11)).toBe(true);
  });

  it("is the latest of the names given when the marked name is not among them (a private name on a public page)", () => {
    const shown = names.filter((name) => name.id !== 11);
    expect(mainPlaceName(shown, 11)?.name).toBe("Invented Door");
    expect(isMarkedMainName(shown, 11)).toBe(false);
  });

  it("is nothing for a place with no name, or no place", () => {
    expect(mainPlaceName([], 11)).toBeUndefined();
    expect(mainPlaceNameOf({ mainNameId: null, names: [] })).toBeNull();
    expect(mainPlaceNameOf(null)).toBeNull();
  });

  it("never marks a name that is not saved yet", () => {
    expect(mainPlaceName([...names, { id: null, name: "Invented New" }], null)?.name).toBe("Invented New");
    expect(mainPlaceName([{ id: null }], null)).toEqual({ id: null });
  });
});
