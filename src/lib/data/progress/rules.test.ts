import { describe, expect, it } from "vitest";
import { nextPassageState, passageState, placeMarks, wordsDocumentable, wordsDocumented, wordsProgress, type ProgressSegment } from "./rules";

// Items 190 and 191: the words-sung rules on invented segments.

const segment = (over: Partial<ProgressSegment> = {}): ProgressSegment => ({ plays: true, versionPassages: 3, portion: [], ...over });

describe("passageState (item 190)", () => {
  it("is sung, not heard or not sung, by the passages covered", () => {
    const row = segment({ portion: [{ passageId: 1, notHeard: false }, { passageId: 2, notHeard: true }] });
    expect(passageState(row, { passageId: 1 })).toBe("sung");
    expect(passageState(row, { passageId: 2 })).toBe("notHeard");
    expect(passageState(row, { passageId: 3 })).toBe("notSung");
  });

  it("is sung when any entry of a passage covered twice is heard", () => {
    const row = segment({ portion: [{ passageId: 1, notHeard: true }, { passageId: 1, notHeard: false }] });
    expect(passageState(row, { passageId: 1 })).toBe("sung");
  });
});

describe("words documented (item 191)", () => {
  it("counts only a play whose words version has passages", () => {
    expect(wordsDocumentable(segment())).toBe(true);
    expect(wordsDocumentable(segment({ plays: false }))).toBe(false);
    expect(wordsDocumentable(segment({ versionPassages: 0 }))).toBe(false);
  });

  it("is done once a passage is marked sung or not heard; no marks is not done", () => {
    expect(wordsDocumented(segment())).toBe(false);
    expect(wordsDocumented(segment({ portion: [{ passageId: 1, notHeard: true }] }))).toBe(true);
    expect(wordsDocumented(segment({ plays: false, portion: [{ passageId: 1, notHeard: false }] }))).toBe(false);
  });

  it("gives N of M over a list, leaving out what is not documentable", () => {
    const marked = segment({ portion: [{ passageId: 1, notHeard: false }] });
    expect(wordsProgress([marked, segment(), segment({ plays: false }), segment({ versionPassages: 0, portion: [{ passageId: 1, notHeard: false }] })])).toEqual({ done: 1, of: 2 });
    expect(wordsProgress([])).toEqual({ done: 0, of: 0 });
  });
});

describe("placeMarks: the switch of each place of the words version (HSA-534)", () => {
  // Verse 1, chorus, verse 2, chorus: the chorus has two places.
  const places = [1, 2, 3, 2].map((passageId) => ({ passageId }));
  const heard = (passageId: number | null, notHeard = false) => ({ passageId, notHeard });

  it("lays a portion in the version's order on its places, the rest not sung", () => {
    expect(placeMarks(places, [])?.map((m) => m.state)).toEqual(["notSung", "notSung", "notSung", "notSung"]);
    expect(placeMarks(places, [heard(1), heard(2, true), heard(3), heard(2)])).toEqual([
      { entry: 0, state: "sung" },
      { entry: 1, state: "notHeard" },
      { entry: 2, state: "sung" },
      { entry: 3, state: "sung" },
    ]);
    // Verse 2 left out: the second chorus takes its own place.
    expect(placeMarks(places, [heard(1), heard(2), heard(2)])?.map((m) => m.entry)).toEqual([0, 1, null, 2]);
    // One chorus reads as the first, unless the entry names the second place.
    expect(placeMarks(places, [heard(2)])?.map((m) => m.entry)).toEqual([null, 0, null, null]);
    expect(placeMarks(places, [{ ...heard(2), place: 3 }])?.map((m) => m.entry)).toEqual([null, null, null, 0]);
    expect(placeMarks(places, [{ ...heard(2), place: 2 }])?.map((m) => m.entry)).toEqual([null, 0, null, null]);
  });

  it("is null when the portion repeats a passage more often, changes the order, or names a new passage", () => {
    expect(placeMarks(places, [heard(1), heard(2), heard(2), heard(2)])).toBeNull();
    expect(placeMarks(places, [heard(3), heard(1)])).toBeNull();
    expect(placeMarks(places, [heard(1), heard(null)])).toBeNull();
  });

  it("cycles sung, not heard, not sung, and sung again", () => {
    expect([nextPassageState("sung"), nextPassageState("notHeard"), nextPassageState("notSung")]).toEqual(["notHeard", "notSung", "sung"]);
  });
});
