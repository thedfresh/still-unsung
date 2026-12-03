import { describe, expect, it } from "vitest";
import { set, song, talk } from "@/lib/shows/test-objects";
import { compactSetlist } from "./compact";

// Invented songs. "›" after a title means the card shows a segue into the next song.
const titles = (sets: ReturnType<typeof compactSetlist>["sets"]) => sets.map((one) => one.songs.map((s) => `${s.title}${s.joinsNext ? " ›" : ""}`));
const runsInto = { joinsNext: true };

describe("compactSetlist", () => {
  it("shows a woven run once per song; the mark comes from each song's last segment", () => {
    // Two songs in and out of each other through eight joined segments; the last part stops.
    const woven = [1, 2, 1, 2, 1, 2, 1].map((work) => song(work, work === 1 ? "Lantern Day" : "Copper Road", runsInto));
    const result = compactSetlist([set([...woven, song(2, "Copper Road"), song(3, "Barn Dance")])]);
    // Copper Road's last segment stops: nothing runs into Barn Dance.
    expect(titles(result.sets)).toEqual([["Lantern Day ›", "Copper Road", "Barn Dance"]]);
  });

  it("shows a sandwich (a song split around another) once, with the joins of the last segments", () => {
    // A > B > A, and the second A stops: A has no mark, and B is the run's last song.
    const stops = compactSetlist([set([song(1, "Blue Hollow", runsInto), song(2, "Quarry Song", runsInto), song(1, "Blue Hollow"), song(3, "Tin Bell")])]);
    expect(titles(stops.sets)).toEqual([["Blue Hollow", "Quarry Song", "Tin Bell"]]);
    // A > B > A > C: the second A runs into C.
    const runsOn = compactSetlist([set([song(1, "Blue Hollow", runsInto), song(2, "Quarry Song", runsInto), song(1, "Blue Hollow", runsInto), song(3, "Tin Bell")])]);
    expect(titles(runsOn.sets)).toEqual([["Blue Hollow ›", "Quarry Song ›", "Tin Bell"]]);
  });

  it("shows a song again in a later run, so a run never seems to segue past it", () => {
    // Harbor Light and Mill Creek were played before. Each later run shows its own songs.
    const result = compactSetlist([
      set([song(1, "Harbor Light"), song(2, "Mill Creek")]),
      set([song(3, "Old Fiddle", runsInto), song(1, "Harbor Light"), song(4, "Night Train", runsInto), song(5, "Low Water", runsInto), song(2, "Mill Creek"), song(6, "Ferry")]),
    ]);
    expect(titles(result.sets)).toEqual([
      ["Harbor Light", "Mill Creek"],
      ["Old Fiddle ›", "Harbor Light", "Night Train ›", "Low Water ›", "Mill Creek", "Ferry"],
    ]);
  });

  it("gives no mark to a song that runs only into a fragment or talk at the end of its run", () => {
    const result = compactSetlist([set([song(1, "Deal", runsInto), song(2, "Heart Of Glass", { counting: "fragment" }), song(3, "Ripple")])]);
    expect(titles(result.sets)).toEqual([["Deal", "Ripple"]]);
    expect(result.fragments).toEqual([{ title: "Heart Of Glass", aborted: false }]);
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

  it("marks a joined run with ›; a set's last song has no mark", () => {
    const result = compactSetlist([set([song(5, "Sugaree", runsInto), song(6, "Independence Day", runsInto), song(7, "Ripple", runsInto)])]);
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
