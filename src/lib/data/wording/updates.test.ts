import { describe, expect, it } from "vitest";
import { canceledWords, dateMoved, dateVenueLine, recordingsLine, setlistCorrectionLine, UNKNOWN_SONG, UPDATE_KIND_WORDS, updatesChangeCount, updatesNoneWords, updatesRangeWords, updatesRowWords, updatesShowCount } from "./updates";

const date = (day: number, certainty = "CONFIRMED") => ({ dateYear: 1979, dateMonth: 5, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: certainty });

describe("the lines of the updates page (item 220)", () => {
  it("names up to three songs and what happened to them, and counts a larger rework", () => {
    expect(setlistCorrectionLine([{ action: "added", title: "Doin' That Rag", set: "Second set" }])).toBe("Added “Doin' That Rag” to Second set");
    expect(setlistCorrectionLine([{ action: "removed", title: UNKNOWN_SONG, set: "" }])).toBe("Removed an unknown song");
    expect(setlistCorrectionLine([{ action: "segue", title: "A", set: "" }])).toBe("Changed the segue after “A”");
    expect(
      setlistCorrectionLine([
        { action: "added", title: "A", set: "Encore" },
        { action: "removed", title: "B", set: "" },
        { action: "replaced", title: "C", oldTitle: "D", set: "" },
      ]),
    ).toBe("Added “A” to Encore; Removed “B”; Changed “D” to “C”");
    expect(setlistCorrectionLine(Array.from({ length: 4 }, () => ({ action: "corrected" as const, title: "A", set: "" })))).toBe("4 songs changed");
    expect(setlistCorrectionLine([null])).toBe("1 song changed");
    expect(setlistCorrectionLine([{ action: "added", title: "A", set: "" }, null])).toBe("2 songs changed");
  });

  it("says a set's new label", () => {
    expect(setlistCorrectionLine([{ action: "relabeled", oldSet: "Second set", set: "Encore" }])).toBe("Second set is now Encore");
    expect(setlistCorrectionLine([{ action: "relabeled", oldSet: "", set: "Encore" }])).toBe("Set is now labeled Encore");
    expect(setlistCorrectionLine([{ action: "relabeled", oldSet: "Encore", set: "Encore 2" }])).toBe("Encore is now Encore 2");
    expect(setlistCorrectionLine([{ action: "relabeled", oldSet: "Second set", set: "" }])).toBe("Second set is now a plain set");
  });

  it("counts a set's new label apart from the songs", () => {
    const songs = Array.from({ length: 4 }, () => ({ action: "added" as const, title: "A", set: "" }));
    const label = { action: "relabeled" as const, oldSet: "", set: "Encore" };
    expect(setlistCorrectionLine([...songs, label])).toBe("4 songs changed; 1 set relabeled");
    expect(setlistCorrectionLine([{ ...label, set: null }])).toBe("1 set relabeled");
    expect(setlistCorrectionLine([label, label, label, label])).toBe("4 sets relabeled");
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

  it("tells two venues of one name apart by their towns", () => {
    const at = (town: string | null) => ({ date: date(6), place: "Keystone", town, status: "TOOK_PLACE" });
    expect(dateVenueLine(at("Berkeley"), at("Palo Alto"), true)).toBe("Venue changed from Keystone, Berkeley to Keystone, Palo Alto");
    expect(dateVenueLine({ ...at("Berkeley"), place: "A" }, at("Palo Alto"), true)).toBe("Venue changed from A to Keystone");
  });

  it("says only that the venue changed when a name is lost, or the two read the same", () => {
    const at = (place: string | null, placeUnknown = false) => ({ date: date(6), place, placeUnknown, status: "TOOK_PLACE" });
    expect(dateVenueLine(at("A"), at(null, true), true)).toBe("Venue changed");
    expect(dateVenueLine(at(null, true), at("A"), true)).toBe("Venue changed");
    expect(dateVenueLine(at("A"), at("A"), true)).toBe("Venue changed");
    expect(dateVenueLine(at("A"), at(null), true)).toBe("Venue removed");
  });

  it("does not move a date when only its certainty changed", () => {
    expect(dateMoved(date(4, "POSSIBLE"), date(4))).toBe(false);
    expect(dateMoved(date(4, "POSSIBLE"), date(5))).toBe(true);
    expect(dateVenueLine({ date: date(4, "POSSIBLE"), place: "A", status: "TOOK_PLACE" }, { date: date(4), place: "A", status: "TOOK_PLACE" }, false)).toBeNull();
  });

  it("names the recordings added in the show page's words", () => {
    expect(recordingsLine(["AUD"])).toBe("Audience recording");
    expect(recordingsLine(["Aud"])).toBe("Audience recording");
    expect(recordingsLine([null])).toBe("Recording");
    expect(recordingsLine(["SBD", null])).toBe("2 recordings");
  });
});

describe("the words of the Recent updates page (HSA-655)", () => {
  it("names each type, each range, the counts and an empty period", () => {
    expect(UPDATE_KIND_WORDS.DATE_VENUE_CORRECTION).toBe("Date and venue corrections");
    expect(updatesRangeWords(30)).toBe("Last 30 days");
    expect([updatesShowCount(1), updatesShowCount(4)]).toEqual(["1 show", "4 shows"]);
    expect([updatesChangeCount(1), updatesChangeCount(12)]).toEqual(["1 change", "12 changes"]);
    expect(updatesNoneWords(null, 7)).toBe("No changes in the last 7 days.");
    expect(updatesNoneWords("SETLIST_CORRECTION", 30)).toBe("No setlist corrections in the last 30 days.");
    expect(updatesNoneWords("WHO_PLAYED", 7)).toBe("No changes to who played in the last 7 days.");
    expect(updatesNoneWords("DATE_VENUE_CORRECTION", 7)).toBe("No date or venue corrections in the last 7 days.");
    expect(updatesNoneWords("START_TIME", 90)).toBe("No start time changes in the last 90 days.");
  });
});

describe("the words of a Recently updated row on the home page (HSA-667)", () => {
  it("names the change that says most, then counts the other types", () => {
    expect(updatesRowWords(["NEW_SETLIST"])).toBe("New setlist");
    expect(updatesRowWords(["RECORDING_ADDED", "SHOW_NOTES", "DATE_VENUE_CORRECTION"])).toBe("Date or venue corrected and 2 more");
    expect(updatesRowWords(["SOURCES", "SHOW_NOTES", "WHO_PLAYED", "NEW_SETLIST", "NEW_DATE"])).toBe("New date and 4 more");
    expect(updatesRowWords(["SHOW_NOTES", "SHOW_NOTES"])).toBe("Show notes");
  });
});
