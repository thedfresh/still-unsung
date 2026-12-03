import { describe, expect, it } from "vitest";
import { set, song, talk } from "@/lib/shows/test-objects";
import { compactSetlist } from "./compact";

// Invented songs. "›" after a title means the card shows a segue into the next song.
const titles = (sets: ReturnType<typeof compactSetlist>["sets"]) => sets.map((one) => one.songs.map((s) => `${s.title}${s.joinsNext ? " ›" : ""}`));
const runsInto = { joinsNext: true };

describe("compactSetlist", () => {
  it("shows a woven run once per song, joined side by side", () => {
    // Two songs in and out of each other through joined segments; the last part stops.
    const woven = [1, 2, 1, 2, 1, 2, 1].map((work) => song(work, work === 1 ? "Lantern Day" : "Copper Road", runsInto));
    const result = compactSetlist([set([...woven, song(2, "Copper Road"), song(3, "Barn Dance")])]);
    // The run holds both songs: Lantern Day runs into Copper Road. Barn Dance is its own run.
    expect(titles(result.sets)).toEqual([["Lantern Day ›", "Copper Road", "Barn Dance"]]);
  });

  it("names fragments after the line and leaves talk, recordings and soundchecks out", () => {
    // The marks are the counting module's: a recording played is not counted, a soundcheck is heard.
    const result = compactSetlist([
      set([song(1, "Deal"), song(2, "Heart Of Glass", { counting: "fragment" }), talk("about the weather"), song(3, "On Air", { counting: null })]),
      set([song(4, "Tuning Song", { counting: "soundcheck" })], { label: "Soundcheck" }),
    ]);
    expect(titles(result.sets)).toEqual([["Deal"]]);
    expect(result.fragments).toEqual([{ title: "Heart Of Glass", aborted: false }]);
  });
});
