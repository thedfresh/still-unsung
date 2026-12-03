import { describe, expect, it } from "vitest";
import { set, song, talk } from "@/lib/shows/test-objects";
import { countWords } from "@/lib/data/wording";
import { countSongs, numberSongs } from "./numbers";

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
});

describe("countWords", () => {

  it("names an aborted song, says one song, and gives more than three fragments as a number", () => {
    expect(countWords({ songs: 1, fragments: [{ title: "Deal", aborted: true }] })).toBe("1 song and an aborted Deal");
    const four = Array.from({ length: 4 }, () => ({ title: "X", aborted: false }));
    expect(countWords({ songs: 2, fragments: four })).toBe("2 songs and 4 fragments");
    expect(countWords({ songs: 0, fragments: [] })).toBe("");
  });
});
