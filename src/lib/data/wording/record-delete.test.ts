import { describe, expect, it } from "vitest";
import { blockHead, blockPlacesWords, deletedRecordWords, recordGoesWords, recordInUseWords } from "./record-delete";

describe("the words of a record's delete (HSA-402)", () => {
  it("counts what goes by kind, in a fixed order, and leaves notes to their attachments", () => {
    const parts = ["Citation", "Version", "Version", "PersonInstrument", "LineupInstrument", "Note", "NoteAttachment", "Unknown"].map((type) => ({ type }));
    expect(recordGoesWords(parts)).toEqual(["2 versions", "2 instruments", "1 citation", "1 note", "1 other record"]);
    expect(recordGoesWords([])).toEqual([]);
  });

  it("says what blocks by link, count and target, with a fallback for a link with no phrase", () => {
    expect(blockHead({ link: "Segment.workId", target: "it", count: 12 })).toBe("12 rows play it");
    expect(blockHead({ link: "Segment.workId", target: "it", count: 1 })).toBe("1 row plays it");
    expect(blockHead({ link: "Thing.otherId", target: 'version "Test words"', count: 2 })).toBe('2 Thing records point at version "Test words"');
  });

  it("names at most five places, then how many more", () => {
    const places = Array.from({ length: 7 }, (_, i) => ({ name: `Row ${i + 1}`, href: null }));
    expect(blockPlacesWords({ places })).toBe("Row 1; Row 2; Row 3; Row 4; Row 5; and 2 more");
    const words = recordInUseWords('work "Test Song"', [{ link: "Segment.workId", target: "it", count: 7, places }]);
    expect(words).toBe('The work "Test Song" cannot be deleted: 7 rows play it (Row 1; Row 2; Row 3; Row 4; Row 5; and 2 more). Move them to another record or delete them first.');
    expect(recordInUseWords('work "Test Song"', [])).toBeNull();
  });

  it("words the list's line after a delete", () => {
    expect(deletedRecordWords('the band "Test Band"', ["1 period", "2 citations"])).toBe('Deleted the band "Test Band", with 1 period, 2 citations.');
    expect(deletedRecordWords('the band "Test Band"', [])).toBe('Deleted the band "Test Band".');
  });
});
