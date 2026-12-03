import { describe, expect, it } from "vitest";
import { compactSetlist } from "./compact-setlist";
import { segment, set, song, talk } from "./test-objects";

const titles = (sets: ReturnType<typeof compactSetlist>["sets"]) => sets.map((one) => one.songs.map((s) => `${s.title}${s.joinsNext ? " ›" : ""}`));

describe("compactSetlist", () => {
  it("shows each song once per show, at its first counted segment", () => {
    const result = compactSetlist([
      set([song(1, "Peggy-O", { joinsNext: true }), song(2, "Dire Wolf", { joinsNext: true }), song(1, "Peggy-O", { joinsNext: true }), song(2, "Dire Wolf")]),
      set([song(1, "Peggy-O"), song(3, "Ripple")]),
    ]);
    expect(titles(result.sets)).toEqual([["Peggy-O ›", "Dire Wolf"], ["Ripple"]]);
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

  it("shows a medley's parts and gives its segue to the last part; a set's last song has no mark", () => {
    const medley = segment({ workId: null, workTitle: null, counting: null, joinsNext: true, children: [song(5, "Sugaree", { joinsNext: true }), song(6, "Independence Day")] });
    const result = compactSetlist([set([medley, song(7, "Ripple", { joinsNext: true })])]);
    expect(titles(result.sets)).toEqual([["Sugaree ›", "Independence Day ›", "Ripple"]]);
  });

  it("links a song with a page and hides a private title", () => {
    const result = compactSetlist([set([song(8, "Althea", { workSlug: "althea" }), song(9, "Secret", { workIsHidden: true, workTitle: null })])]);
    expect(result.sets[0]?.songs.map((s) => [s.title, s.href])).toEqual([
      ["Althea", "/songs/althea"],
      ["Title not public", null],
    ]);
  });

  it("drops a set with no song", () => {
    expect(compactSetlist([set([talk("hello")])]).sets).toEqual([]);
  });
});
