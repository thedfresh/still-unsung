import { describe, expect, it } from "vitest";
import type { PublicLineupLine } from "@/lib/data/public/show-types";
import { lineupText } from "./setlist";
import { set, song, talk } from "./test-objects";
import { whoPlayed } from "./who-played";

function line(id: number, name: string, over: Partial<PublicLineupLine> = {}): PublicLineupLine {
  return { id, personId: id, name, personSlug: null, instruments: [], role: "guest", certainty: "CONFIRMED", ...over };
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

  it("joins one person's entries into one line: places in order, instruments as a union", () => {
    const sets = [
      set([song(1, "Song A", { lineup: [line(7, "Jane Doe", { instruments: ["guitar"] })] }), song(2, "Song B", { lineup: [line(7, "Jane Doe", { instruments: ["guitar", "harp"] })] }), song(3, "Song C", { lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] })], { label: "Set 1" }),
      set([song(4, "Song D")], { label: "Set 2", lineup: [line(7, "Jane Doe")] }),
    ];
    const lines = whoPlayed([], sets);
    expect(lines.map(lineupText)).toEqual(["with Jane Doe on guitar and harp, on Song A and Song B, possibly on Song C, and in Set 2"]);
  });

  it("lists the places in setlist order: songs of Set 1 come before a guest's Set 2", () => {
    const sets = [
      set([song(1, "Song A", { lineup: [line(7, "Jane Doe")] }), song(2, "Song B", { lineup: [line(7, "Jane Doe")] })], { label: "Set 1" }),
      set([song(3, "Song C")], { label: "Set 2", lineup: [line(7, "Jane Doe")] }),
    ];
    expect(whoPlayed([], sets).map(lineupText)).toEqual(["with Jane Doe, on Song A and Song B, in Set 2"]);
  });

  it("drops a song that its set covers, and keeps one that is less doubtful than its set", () => {
    const covered = [
      set([song(1, "Song A", { lineup: [line(7, "Jane Doe")] }), song(2, "Song B", { lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] })], { label: "Set 1", lineup: [line(7, "Jane Doe")] }),
      set([]),
    ];
    expect(whoPlayed([], covered).map(lineupText)).toEqual(["with Jane Doe, in Set 1"]);
    const kept = [set([song(1, "Song A", { lineup: [line(7, "Jane Doe")] })], { label: "Set 1", lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] }), set([])];
    expect(whoPlayed([], kept).map(lineupText)).toEqual(["with Jane Doe, possibly in Set 1, and on Song A"]);
  });

  it("covers every place with the set entry of a one-set show: the guest is the show's", () => {
    const sets = [set([song(1, "Song A", { lineup: [line(7, "Jane Doe")] })], { lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] })];
    expect(whoPlayed([], sets).map(lineupText)).toEqual(["possibly with Jane Doe"]);
  });

  it("names the doubt of each place, and of the whole line when every place is doubtful", () => {
    const mixed = [set([song(1, "Song A", { lineup: [line(7, "Jane Doe")] }), song(2, "Song B", { lineup: [line(7, "Jane Doe")] }), song(3, "Song C", { lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] })])];
    expect(whoPlayed([], mixed).map(lineupText)).toEqual(["with Jane Doe, on Song A and Song B, and possibly on Song C"]);
    const all = [set([song(1, "Song A", { lineup: [line(7, "Jane Doe", { certainty: "PROBABLE" })] }), song(2, "Song B", { lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] })])];
    expect(whoPlayed([], all).map(lineupText)).toEqual(["with Jane Doe, on Song A, and possibly on Song B"]);
    const both = [set([song(1, "Song A", { lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] }), song(2, "Song B", { lineup: [line(7, "Jane Doe", { certainty: "POSSIBLE" })] })])];
    expect(whoPlayed([], both).map(lineupText)).toEqual(["possibly with Jane Doe, on Song A and Song B"]);
  });

  it("lists a show-wide guest once, with no place, when they also have a set or song entry", () => {
    const sets = [set([song(1, "Song A", { lineup: [line(5, "Show Guest")] })], { label: "Set 1" }), set([])];
    expect(whoPlayed([line(5, "Show Guest", { instruments: ["bass"] })], sets).map(lineupText)).toEqual(["with Show Guest on bass"]);
  });

  it("lists a member marked a guest on one set or song once, as the member line", () => {
    const sets = [set([song(1, "Song A", { lineup: [line(1, "Band Member")] })], { label: "Set 1", lineup: [line(1, "Band Member")] }), set([])];
    expect(whoPlayed([line(1, "Band Member", { role: "member" })], sets).map(lineupText)).toEqual(["Band Member"]);
  });
});
