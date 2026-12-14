import { describe, expect, it } from "vitest";
import { insertAt, MARKS, wrapSelection } from "./text-marks";

describe("the page text toolbar's edits (HSA-536)", () => {
  it("puts bold round the selected words and keeps them selected", () => {
    expect(wrapSelection("He sang Ripple twice", 8, 14, MARKS.bold)).toEqual({ text: "He sang **Ripple** twice", start: 10, end: 16 });
  });

  it("puts two marks at the caret when nothing is selected, with the caret between them", () => {
    expect(wrapSelection("Notes", 5, 5, MARKS.italic)).toEqual({ text: "Notes__", start: 6, end: 6 });
  });

  it("puts a text in place of the selection, with the caret after it", () => {
    expect(insertAt("See here", 4, 8, "[[")).toEqual({ text: "See [[", start: 6, end: 6 });
    expect(insertAt("", 0, 0, "A long text.")).toEqual({ text: "A long text.", start: 12, end: 12 });
  });
});
