import { describe, expect, it } from "vitest";
import { compactSetlist } from "./compact-setlist";
import { fragmentCount, numbered, segment, set, song, talk } from "./test-objects";

const titles = (sets: ReturnType<typeof compactSetlist>["sets"]) => sets.map((one) => one.songs.map((s) => `${s.title}${s.joinsNext ? " ›" : ""}`));

// Which segment is a song, a fragment or talk is the counting view's decision (tests/db/counting.test.ts);
// here each segment carries its facts.
describe("compactSetlist", () => {
  it("shows each song once per show, at its first counted segment", () => {
    const result = compactSetlist([
      set([
        song(1, "Peggy-O", { joinsNext: true, count: numbered(1) }),
        song(2, "Dire Wolf", { joinsNext: true, count: numbered(2) }),
        song(1, "Peggy-O", { joinsNext: true, count: numbered(1, true) }),
        song(2, "Dire Wolf", { count: numbered(2, true) }),
      ]),
      set([song(1, "Peggy-O", { count: numbered(1, true) }), song(3, "Ripple", { count: numbered(3) })]),
    ]);
    expect(titles(result.sets)).toEqual([["Peggy-O ›", "Dire Wolf"], ["Ripple"]]);
  });

  it("names fragments after the line and leaves out what has no number", () => {
    const result = compactSetlist([
      set([song(1, "Deal", { count: numbered(1) }), song(2, "Heart Of Glass", { count: fragmentCount() }), talk("about the weather"), song(3, "On Air")]),
      set([song(4, "Tuning Song")], { label: "Soundcheck" }),
    ]);
    expect(titles(result.sets)).toEqual([["Deal"]]);
    expect(result.fragments).toEqual([{ title: "Heart Of Glass", aborted: false }]);
  });

  it("shows a medley's parts and gives its segue to the last part; a set's last song has no mark", () => {
    const parts = [song(5, "Sugaree", { joinsNext: true, count: numbered(1) }), song(6, "Independence Day", { count: numbered(2) })];
    const medley = segment({ workId: null, workTitle: null, joinsNext: true, children: parts });
    const result = compactSetlist([set([medley, song(7, "Ripple", { joinsNext: true, count: numbered(3) })])]);
    expect(titles(result.sets)).toEqual([["Sugaree ›", "Independence Day ›", "Ripple"]]);
  });

  it("links a song with a page and hides a private title", () => {
    const result = compactSetlist([
      set([song(8, "Althea", { workSlug: "althea", count: numbered(1) }), song(9, "Secret", { workIsHidden: true, workTitle: null, count: numbered(2) })]),
    ]);
    expect(result.sets[0]?.songs.map((s) => [s.title, s.href])).toEqual([
      ["Althea", "/songs/althea"],
      ["Title not public", null],
    ]);
  });

  it("drops a set with no song", () => {
    expect(compactSetlist([set([talk("hello")])]).sets).toEqual([]);
  });
});
