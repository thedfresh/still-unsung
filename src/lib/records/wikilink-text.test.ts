import { describe, expect, it } from "vitest";
import { insertLink, openLink, wikilinkOf } from "./wikilink-text";

describe("the wikilink of a record", () => {
  it("writes the forms the resolver reads", () => {
    expect(wikilinkOf("work", "Ripple")).toBe("[[song:Ripple]]");
    expect(wikilinkOf("person", "Test Person")).toBe("[[person:Test Person]]");
    expect(wikilinkOf("place", "Test Hall")).toBe("[[place:Test Hall]]");
    expect(wikilinkOf("show", "1978-10-14")).toBe("[[1978-10-14]]");
  });

  it("writes none for a name that would break the link", () => {
    expect(wikilinkOf("work", "A | B")).toBeNull();
    expect(wikilinkOf("work", "A [B]")).toBeNull();
    expect(wikilinkOf("person", "  ")).toBeNull();
  });
});

describe("the open link", () => {
  it("finds the text typed after [[ before the caret", () => {
    expect(openLink("See [[Rip", 9)).toEqual({ start: 4, query: "Rip" });
    expect(openLink("[[", 2)).toEqual({ start: 0, query: "" });
  });

  it("is none after the link closes, after a line break, or with no [[", () => {
    expect(openLink("See [[Ripple]] and", 18)).toBeNull();
    expect(openLink("See [[Rip\nple", 13)).toBeNull();
    expect(openLink("See Rip", 7)).toBeNull();
  });

  it("takes the last [[ before the caret", () => {
    expect(openLink("[[a]] and [[b", 13)).toEqual({ start: 10, query: "b" });
  });
});

describe("a pick", () => {
  it("replaces the open link and puts the caret after the new one", () => {
    const text = "See [[Rip here";
    const open = openLink(text, 9)!;
    expect(insertLink(text, open, 9, "[[song:Ripple]]")).toEqual({ text: "See [[song:Ripple]] here", caret: 19 });
  });

  it("takes the closing brackets that stand after the caret", () => {
    const text = "See [[Rip]] here";
    const open = openLink(text, 9)!;
    expect(insertLink(text, open, 9, "[[song:Ripple]]").text).toBe("See [[song:Ripple]] here");
  });
});
