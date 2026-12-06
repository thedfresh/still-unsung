import { describe, expect, it } from "vitest";
import { relabelWords } from "@/lib/data/wording/passages";
import { proposeLabels } from "./labels";

// Invented passages of "Test Song". Keys are passage IDs; `places` is the standard version's order.

const verse = (key: number, label: string) => ({ key, label, role: "VERSE" });

describe("proposeLabels", () => {
  it("removing a verse renumbers the verses after it, and returns only the labels that change", () => {
    const passages = [verse(1, "verse 1"), verse(2, "verse 2"), verse(3, "verse 3"), verse(4, "verse 4")];
    // Verse 2 is no longer sung in the standard version.
    expect(proposeLabels(passages, [1, 3, 4])).toEqual([
      { key: 3, from: "verse 3", to: "verse 2" },
      { key: 4, from: "verse 4", to: "verse 3" },
    ]);
    expect(proposeLabels(passages, [1, 2, 3, 4])).toEqual([]);
  });

  it("numbers by the order in which the version first sings each passage; a repeat does not count again", () => {
    const passages = [verse(1, "verse 1"), verse(2, "verse 2"), { key: 3, label: "chorus", role: "CHORUS" }];
    expect(proposeLabels(passages, [2, 3, 1, 3, 2])).toEqual([
      { key: 2, from: "verse 2", to: "verse 1" },
      { key: 1, from: "verse 1", to: "verse 2" },
    ]);
  });

  it("a single chorus is 'chorus'; two are 'chorus 1' and 'chorus 2'; refrain and bridge the same; a single verse keeps its number", () => {
    expect(proposeLabels([{ key: 1, label: "chorus 1", role: "CHORUS" }, verse(2, "verse")], [2, 1])).toEqual([
      { key: 2, from: "verse", to: "verse 1" },
      { key: 1, from: "chorus 1", to: "chorus" },
    ]);
    const two = [
      { key: 1, label: "bridge", role: "BRIDGE" },
      { key: 2, label: "bridge", role: "BRIDGE" },
      { key: 3, label: "refrain", role: "REFRAIN" },
    ];
    expect(proposeLabels(two, [1, 3, 2])).toEqual([
      { key: 1, from: "bridge", to: "bridge 1" },
      { key: 2, from: "bridge", to: "bridge 2" },
    ]);
  });

  it("a passage with no role, with the role 'other', or not placed in the standard version keeps its label", () => {
    const passages = [{ key: 1, label: "spoken intro", role: null }, { key: 2, label: "tag", role: "OTHER" }, verse(3, "verse 9"), verse(4, "verse 7")];
    expect(proposeLabels(passages, [1, 2, 3])).toEqual([{ key: 3, from: "verse 9", to: "verse 1" }]);
  });
});

describe("relabelWords", () => {
  it("reads a run that moves by one step as one, and any other change on its own", () => {
    const run = [7, 8, 9, 10, 11, 12].map((n) => ({ from: `verse ${n}`, to: `verse ${n - 1}` }));
    expect(relabelWords(run)).toBe("verse 7 to verse 12 become verse 6 to verse 11");
    expect(relabelWords([{ from: "chorus", to: "chorus 1" }, ...run.slice(0, 1)])).toBe("chorus becomes chorus 1; verse 7 becomes verse 6");
  });
});
