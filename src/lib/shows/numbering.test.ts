import { describe, expect, it } from "vitest";
import { segment, set, song, talk } from "@/lib/shows/test-objects";
import { countSongs, isTalk, numberSongs } from "./numbering";
import { countWords } from "./public-words";

describe("numberSongs", () => {
  it("gives a split song one number: its later parts say continued", () => {
    // A medley like Lupo's 1980: Independence Day and Sugaree, in and out of each other.
    const parts = [
      song(1, "Independence Day", { id: 11, joinsNext: true }),
      song(2, "Sugaree", { id: 12, joinsNext: true }),
      song(1, "Independence Day", { id: 13, joinsNext: true }),
      song(2, "Sugaree", { id: 14 }),
    ];
    const numbers = numberSongs([set([song(9, "Friend Of The Devil", { id: 10 }), segment({ id: 20, workId: null, workTitle: null, children: parts })])]);
    expect(numbers.get(10)).toEqual({ number: 1, continued: false, fragment: false });
    expect(numbers.get(20)).toEqual({ number: null, continued: false, fragment: false });
    expect(numbers.get(11)).toEqual({ number: 2, continued: false, fragment: false });
    expect(numbers.get(12)).toEqual({ number: 3, continued: false, fragment: false });
    expect(numbers.get(13)).toEqual({ number: 2, continued: true, fragment: false });
    expect(numbers.get(14)).toEqual({ number: 3, continued: true, fragment: false });
  });

  it("gives fragments and aborted segments no number, and marks them", () => {
    const numbers = numberSongs([
      set([song(1, "A", { id: 1 }), song(2, "Tease", { id: 2, extent: "FRAGMENT" }), song(3, "Stop", { id: 3, extent: "ABORTED" }), song(4, "B", { id: 4, extent: "PARTIAL" })]),
    ]);
    expect(numbers.get(2)).toEqual({ number: null, continued: false, fragment: true });
    expect(numbers.get(3)).toEqual({ number: null, continued: false, fragment: true });
    expect(numbers.get(4)?.number).toBe(2);
  });

  it("never numbers talk, an interview, a recording played, an uncounted kind or a soundcheck", () => {
    const numbers = numberSongs([
      set([song(5, "Check", { id: 5 })], { counts: false }),
      set([
        talk("Hello", { id: 1 }),
        song(2, "An interview", { id: 2, delivery: "SPOKEN", workCounts: false }),
        song(3, "On the radio", { id: 3, delivery: "RECORDING_PLAYED" }),
        song(4, "A poem", { id: 4, workCounts: false }),
        song(6, "Real song", { id: 6 }),
      ]),
    ]);
    for (const id of [1, 2, 3, 4, 5]) expect(numbers.get(id)?.number, String(id)).toBeNull();
    expect(numbers.get(6)?.number).toBe(1);
  });

  it("counts a song played again in another set once (once per show)", () => {
    const count = countSongs([set([song(1, "A"), song(2, "B")]), set([song(1, "A")])]);
    expect(count.songs).toBe(2);
  });

  it("counts each segment with no public work as its own song", () => {
    expect(countSongs([set([segment({ workId: null, workTitle: null }), segment({ workId: null, workTitle: null, workIsHidden: true })])]).songs).toBe(2);
  });
});

describe("isTalk", () => {
  it("is spoken with no work, or a spoken work of a kind that does not count", () => {
    expect(isTalk(talk("x"))).toBe(true);
    expect(isTalk(song(1, "Interview", { delivery: "SPOKEN", workCounts: false }))).toBe(true);
    expect(isTalk(song(1, "Recited lyric", { delivery: "SPOKEN" }))).toBe(false);
    // A spoken private work stays in the setlist as "Title not public".
    expect(isTalk(segment({ workId: null, workTitle: null, workIsHidden: true, delivery: "SPOKEN" }))).toBe(false);
  });
});

describe("countWords", () => {
  it("says the count as the summary uses it", () => {
    const sets = [set([...Array.from({ length: 23 }, (_, i) => song(i + 1, `S${i}`)), song(99, "Heart Of Glass", { extent: "FRAGMENT" })])];
    expect(countWords(countSongs(sets))).toBe("23 songs and a fragment of Heart Of Glass");
  });

  it("names an aborted song, says one song, and gives more than three fragments as a number", () => {
    expect(countWords({ songs: 1, fragments: [{ title: "Deal", aborted: true }] })).toBe("1 song and an aborted Deal");
    const four = Array.from({ length: 4 }, () => ({ title: "X", aborted: false }));
    expect(countWords({ songs: 2, fragments: four })).toBe("2 songs and 4 fragments");
    expect(countWords({ songs: 0, fragments: [] })).toBe("");
  });
});
