import { describe, expect, it } from "vitest";
import type { PublicLineupLine } from "@/lib/data/public/show-types";
import { lineupText } from "./setlist";
import { set, song, talk } from "./test-objects";
import { whoPlayed } from "./who-played";

function line(id: number, name: string, over: Partial<PublicLineupLine> = {}): PublicLineupLine {
  return { id, name, personSlug: null, instruments: [], role: "guest", certainty: "CONFIRMED", ...over };
}

describe("whoPlayed", () => {
  it("adds the guests of a set and of a song after the show's lines, with where they played", () => {
    const sets = [
      set([song(1, "Song A", { lineup: [line(3, "Song Guest", { instruments: ["harp"] })] }), talk("hello", { lineup: [line(4, "Talk Guest")] })], { label: "Set 1", lineup: [line(2, "Set Guest", { certainty: "POSSIBLE" })] }),
      set([song(2, "Song B")], { label: "Set 2" }),
    ];
    const lines = whoPlayed([line(1, "Band Member", { role: "member" }), line(5, "Show Guest")], sets);
    expect(lines.map((one) => [one.name, lineupText(one)])).toEqual([
      ["Band Member", "Band Member"],
      ["Show Guest", "with Show Guest"],
      ["Set Guest", "possibly with Set Guest, in Set 1"],
      ["Song Guest", "with Song Guest on harp, on Song A"],
      ["Talk Guest", "with Talk Guest, in stage talk"],
    ]);
  });

  it("names no set when the show has one set: its guest is the show's guest", () => {
    const lines = whoPlayed([], [set([song(1, "Song A")], { lineup: [line(2, "Set Guest")] })]);
    expect(lines.map(lineupText)).toEqual(["with Set Guest"]);
  });

  it("leaves out a member of a set and an absent one: only guests are added", () => {
    const sets = [set([song(1, "Song A")], { lineup: [line(2, "Set Member", { role: "member" }), line(3, "Gone", { role: "absent" })] }), set([])];
    expect(whoPlayed([], sets)).toEqual([]);
  });
});
