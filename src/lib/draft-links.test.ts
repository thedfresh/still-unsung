import { describe, expect, it } from "vitest";
import { draftTitle } from "./draft-links";

// HSA-438: a draft is named by its record, and the ID is only a fallback.

describe("draftTitle", () => {
  it("uses the show's name as it is", () => {
    expect(draftTitle("show", "12", "Show 1980-11-14, Test Radio · Test Band")).toBe("Show 1980-11-14, Test Radio · Test Band");
  });
  it("names a work, a person and its lyrics by name", () => {
    expect(draftTitle("work", "40", "Test Song")).toBe("Work Test Song");
    expect(draftTitle("person", "3", "Test Person")).toBe("Person Test Person");
    expect(draftTitle("lyrics", "40", "Test Song")).toBe("Lyrics of Test Song");
  });
  it("keeps the ID for a record that no longer exists", () => {
    expect(draftTitle("show", "12", null)).toBe("Show 12");
    expect(draftTitle("lyrics", "40", null)).toBe("Lyrics of work 40");
  });
  it("says a new record is not saved yet", () => {
    expect(draftTitle("work", "new-1", null)).toBe("New work, not saved yet");
  });
});
