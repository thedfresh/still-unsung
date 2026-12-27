import { describe, expect, it } from "vitest";
import { canceledWords, dateVenueLine, recordingsLine, setlistCorrectionLine, UNKNOWN_SONG } from "./updates";

const date = (day: number) => ({ dateYear: 1979, dateMonth: 5, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" });

describe("the lines of the updates page (item 220)", () => {
  it("names one song and what happened to it, and counts a larger rework", () => {
    expect(setlistCorrectionLine([{ action: "added", title: "Doin' That Rag", set: "Second set" }])).toBe("Added “Doin' That Rag” to Second set");
    expect(setlistCorrectionLine([{ action: "removed", title: UNKNOWN_SONG, set: "" }])).toBe("Removed an unknown song");
    expect(setlistCorrectionLine([{ action: "segue", title: "A", set: "" }])).toBe("Changed the segue after “A”");
    expect(setlistCorrectionLine(Array.from({ length: 9 }, () => ({ action: "corrected" as const, title: "A", set: "" })))).toBe("9 songs changed");
    expect(setlistCorrectionLine([null])).toBe("1 song changed");
  });

  it("gives the old and the new date and venue, and a canceled show", () => {
    const at = (day: number, place: string | null, status = "TOOK_PLACE") => ({ date: date(day), place, status });
    expect(dateVenueLine(at(6, "A"), at(7, "A"), false)).toBe("Date moved from May 6, 1979 to May 7, 1979");
    expect(dateVenueLine(at(6, "A"), at(6, "B"), true)).toBe("Venue changed from A to B");
    expect(dateVenueLine(at(6, null), at(6, "B"), true)).toBe("Venue added: B");
    expect(dateVenueLine(at(6, "A"), at(6, "A", "CANCELED"), false)).toBe("Show canceled");
    expect(dateVenueLine(at(6, "A"), at(6, "A"), false)).toBeNull();
    expect(canceledWords("CANCELED", "TOOK_PLACE")).toBe("No longer canceled");
    expect(canceledWords("TOOK_PLACE", "SPURIOUS")).toBeNull();
  });

  it("names the recordings added", () => {
    expect(recordingsLine(["AUD"])).toBe("AUD recording");
    expect(recordingsLine([null])).toBe("Recording");
    expect(recordingsLine(["SBD", null])).toBe("2 recordings");
  });
});
