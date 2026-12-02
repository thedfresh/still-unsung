import { describe, expect, it } from "vitest";
import { fragmentCount, numbered, segment, set, song, talk } from "@/lib/shows/test-objects";
import { countSongs, isTalk, numberSongs } from "./numbering";
import { countWords } from "./public-words";

// The counting rules (which segment takes a number, a fragment, talk) are the view's: tests/db/counting.test.ts
// and tests/db/agreement.test.ts test them. These tests check that the show page reads the facts as given.

describe("numberSongs and countSongs", () => {
  it("read each segment's facts, inside containers too, and count a continued part once", () => {
    const parts = [song(1, "Independence Day", { id: 11, count: numbered(2) }), song(2, "Sugaree", { id: 12, count: numbered(2, true) })];
    const sets = [
      set([song(9, "Friend Of The Devil", { id: 10, count: numbered(1) }), segment({ id: 20, workId: null, workTitle: null, children: parts })]),
      set([song(3, "Deal", { id: 30, count: fragmentCount(true) }), talk("Hello", { id: 31 })]),
    ];
    const numbers = numberSongs(sets);
    expect(numbers.get(10)).toMatchObject({ number: 1, continued: false });
    expect(numbers.get(20)).toMatchObject({ number: null });
    expect(numbers.get(12)).toMatchObject({ number: 2, continued: true });
    expect(numbers.get(30)).toMatchObject({ number: null, fragment: true });
    expect(countSongs(sets)).toEqual({ songs: 2, fragments: [{ title: "Deal", aborted: true }] });
  });
});

describe("isTalk", () => {
  it("reads the talk fact", () => {
    expect(isTalk(talk("x"))).toBe(true);
    expect(isTalk(song(1, "Recited lyric", { delivery: "SPOKEN" }))).toBe(false);
  });
});

describe("countWords", () => {
  it("says the count as the summary uses it", () => {
    const sets = [set([...Array.from({ length: 23 }, (_, i) => song(i + 1, `S${i}`, { count: numbered(i + 1) })), song(99, "Heart Of Glass", { count: fragmentCount() })])];
    expect(countWords(countSongs(sets))).toBe("23 songs and a fragment of Heart Of Glass");
  });

  it("names an aborted song, says one song, and gives more than three fragments as a number", () => {
    expect(countWords({ songs: 1, fragments: [{ title: "Deal", aborted: true }] })).toBe("1 song and an aborted Deal");
    const four = Array.from({ length: 4 }, () => ({ title: "X", aborted: false }));
    expect(countWords({ songs: 2, fragments: four })).toBe("2 songs and 4 fragments");
    expect(countWords({ songs: 0, fragments: [] })).toBe("");
  });
});
