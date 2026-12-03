import { describe, expect, it } from "vitest";
import { segment, set, song, talk } from "@/lib/shows/test-objects";
import { countWords } from "@/lib/shows/public-words";
import { countSongs, isTalk, numberSongs } from "./numbers";

describe("numberSongs", () => {
  it("gives a split song one number: its later parts say continued", () => {
    // A medley like Lupo's 1980: Independence Day and Sugaree, in and out of each other.
    const parts = [
      song(1, "Independence Day", { id: 11, joinsNext: true }),
      song(2, "Sugaree", { id: 12, joinsNext: true }),
      song(1, "Independence Day", { id: 13, joinsNext: true }),
      song(2, "Sugaree", { id: 14 }),
    ];
    const numbers = numberSongs([set([song(9, "Friend Of The Devil", { id: 10 }), ...parts])]);
    expect(numbers.get(10)).toEqual({ number: 1, continued: false, fragment: false });
    expect(numbers.get(11)).toEqual({ number: 2, continued: false, fragment: false });
    expect(numbers.get(12)).toEqual({ number: 3, continued: false, fragment: false });
    expect(numbers.get(13)).toEqual({ number: 2, continued: true, fragment: false });
    expect(numbers.get(14)).toEqual({ number: 3, continued: true, fragment: false });
  });

  it("gives fragments and aborted segments no number, and marks them", () => {
    const numbers = numberSongs([
      set([song(1, "A", { id: 1 }), song(2, "Tease", { id: 2, counting: "fragment" }), song(3, "Stop", { id: 3, counting: "aborted" }), song(4, "B", { id: 4 })]),
    ]);
    expect(numbers.get(2)).toEqual({ number: null, continued: false, fragment: true });
    expect(numbers.get(3)).toEqual({ number: null, continued: false, fragment: true });
    expect(numbers.get(4)?.number).toBe(2);
    expect(countSongs([set([song(3, "Stop", { counting: "aborted" })])]).fragments).toEqual([{ title: "Stop", aborted: true }]);
  });

  it("numbers only the counting module's counted plays: never a soundcheck or an uncounted segment", () => {
    // The marks come from the counting module: talk, an interview, a recording played and a poem have none.
    const numbers = numberSongs([
      set([song(5, "Check", { id: 5, counting: "soundcheck" })]),
      set([
        talk("Hello", { id: 1 }),
        song(2, "An interview", { id: 2, delivery: "SPOKEN", workCounts: false, counting: null }),
        song(3, "On the radio", { id: 3, delivery: "RECORDING_PLAYED", counting: null }),
        song(4, "A poem", { id: 4, workCounts: false, counting: null }),
        song(6, "Real song", { id: 6 }),
      ]),
    ]);
    for (const id of [1, 2, 3, 4, 5]) expect(numbers.get(id)?.number, String(id)).toBeNull();
    expect(numbers.get(5)?.fragment).toBe(false);
    expect(numbers.get(6)?.number).toBe(1);
  });

  it("counts a song played again in another set once (once per show)", () => {
    const count = countSongs([set([song(1, "A"), song(2, "B")]), set([song(1, "A")])]);
    expect(count.songs).toBe(2);
  });

  it("counts each segment with no public work as its own song", () => {
    expect(countSongs([set([segment({ workId: null, workTitle: null }), segment({ workId: null, workTitle: null, workIsHidden: true })])]).songs).toBe(2);
  });

  it("gives each segment of a private work its own number: only a public work keys the number", () => {
    // Two parts of one private work, split around a public song. The rows carry no work ID for it.
    const hidden = { workId: null, workTitle: null, workIsHidden: true };
    const numbers = numberSongs([set([segment({ id: 1, ...hidden, joinsNext: true }), song(5, "Public Song", { id: 2, joinsNext: true }), segment({ id: 3, ...hidden })])]);
    expect([1, 2, 3].map((id) => numbers.get(id))).toEqual([
      { number: 1, continued: false, fragment: false },
      { number: 2, continued: false, fragment: false },
      { number: 3, continued: false, fragment: false },
    ]);
  });

  it("is not the row's place in the set: the admin's row numbers (1, 1.1, 2) count every row", () => {
    // Rows 1 to 5 in the editor: talk, a fragment, a song, its second part, another song.
    const numbers = numberSongs([
      set([
        talk("hello", { id: 1 }),
        song(7, "Tease", { id: 2, counting: "fragment" }),
        song(8, "First Song", { id: 3, joinsNext: true }),
        song(8, "First Song", { id: 4 }),
        song(9, "Second Song", { id: 5 }),
      ]),
    ]);
    expect([1, 2, 3, 4, 5].map((id) => numbers.get(id)?.number ?? null)).toEqual([null, null, 1, 1, 2]);
    expect(numbers.get(4)?.continued).toBe(true);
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
    const sets = [set([...Array.from({ length: 23 }, (_, i) => song(i + 1, `S${i}`)), song(99, "Heart Of Glass", { counting: "fragment" })])];
    expect(countWords(countSongs(sets))).toBe("23 songs and a fragment of Heart Of Glass");
  });

  it("names an aborted song, says one song, and gives more than three fragments as a number", () => {
    expect(countWords({ songs: 1, fragments: [{ title: "Deal", aborted: true }] })).toBe("1 song and an aborted Deal");
    const four = Array.from({ length: 4 }, () => ({ title: "X", aborted: false }));
    expect(countWords({ songs: 2, fragments: four })).toBe("2 songs and 4 fragments");
    expect(countWords({ songs: 0, fragments: [] })).toBe("");
  });
});
