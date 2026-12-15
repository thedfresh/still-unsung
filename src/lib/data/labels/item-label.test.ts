import { describe, expect, it } from "vitest";
import { firstWords, itemName, itemNames, itemNamesByKey, savedQuotedNames } from "./item-label";

describe("itemName", () => {
  it("names an item by its own words", () => {
    expect(itemName("  Robert Hunter ", "member")).toBe("Robert Hunter");
  });

  it("names an empty item 'the new <thing>'", () => {
    expect(itemName("", "member")).toBe("the new member");
    expect(itemName(null, "name")).toBe("the new name");
    expect(itemName("   ", "creator")).toBe("the new creator");
  });
});

describe("itemNames", () => {
  it("keeps a name that reads like no other", () => {
    expect(itemNames(["Robert Hunter", "Jerry Garcia"], (w) => w, "member")).toEqual(["Robert Hunter", "Jerry Garcia"]);
  });

  it("tells two items that read alike apart, in list order", () => {
    expect(itemNames(["Robert Hunter", "Jerry Garcia", "robert hunter"], (w) => w, "member")).toEqual(["Robert Hunter no. 1", "Jerry Garcia", "robert hunter no. 2"]);
  });

  it("tells two new items apart", () => {
    expect(itemNames(["", "Mickey Hart", ""], (w) => w, "member")).toEqual(["the new member no. 1", "Mickey Hart", "the new member no. 2"]);
  });

  it("gives no number to a lone new item", () => {
    expect(itemNames(["Mickey Hart", ""], (w) => w, "name")).toEqual(["Mickey Hart", "the new name"]);
  });

  it("names by key", () => {
    const rows = [
      { key: "a", who: "Bill Kreutzmann" },
      { key: "b", who: "" },
    ];
    expect(itemNamesByKey(rows, (r) => r.who, "member")).toEqual(
      new Map([
        ["a", "Bill Kreutzmann"],
        ["b", "the new member"],
      ]),
    );
  });
});

describe("savedQuotedNames (HSA-541)", () => {
  const saved = ["Box of Rain", "Ripple"];

  it("keeps a row's saved name while its text is typed", () => {
    expect(savedQuotedNames(["Box of Ra", "Ripple"], saved, "name")).toEqual(['the name "Box of Rain"', 'the name "Ripple"']);
  });

  it("names a moved row by its own text, and a new row as new until it is saved", () => {
    expect(savedQuotedNames(["Ripple", "Box of Rain", "Bo"], saved, "name")).toEqual(['the name "Ripple"', 'the name "Box of Rain"', "the new name"]);
  });
});

describe("firstWords", () => {
  it("keeps a short text whole", () => {
    expect(firstWords("Taped from the **soundboard**.")).toBe("Taped from the soundboard.");
  });

  it("cuts a long text after the first words", () => {
    expect(firstWords("one two three four five six seven eight")).toBe("one two three four five six…");
    expect(firstWords("one two three", 2)).toBe("one two…");
  });
});
