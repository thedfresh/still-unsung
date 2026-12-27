import { describe, expect, it } from "vitest";
import { shownTalk, talkFlagApplies, type StageTalkEntry } from "./stage-talk";

const entry = (number: number, flagged: boolean): StageTalkEntry => ({ number, id: number * 10, lead: `Before ${number}`, interview: null, lines: [], flagged });

describe("talkFlagApplies", () => {
  it("applies the flag on every show type but Interview, in any case", () => {
    expect(talkFlagApplies("Public performance")).toBe(true);
    expect(talkFlagApplies("Studio Session")).toBe(true);
    expect(talkFlagApplies("Interview")).toBe(false);
    expect(talkFlagApplies(" interview ")).toBe(false);
  });
});

describe("shownTalk", () => {
  it("keeps the flagged entries, numbered again from 1, and says that some were left out", () => {
    const shown = shownTalk([entry(1, false), entry(2, true), entry(3, true)], true);
    expect(shown.entries.map((kept) => [kept.id, kept.number])).toEqual([
      [20, 1],
      [30, 2],
    ]);
    expect(shown.leftOut).toBe(true);
  });

  it("leaves nothing out when every entry is flagged, or when there is no talk", () => {
    expect(shownTalk([entry(1, true)], true).leftOut).toBe(false);
    expect(shownTalk([], true)).toEqual({ entries: [], leftOut: false });
  });

  it("keeps every entry when the flag does not apply", () => {
    const shown = shownTalk([entry(1, false), entry(2, true)], false);
    expect(shown.entries.map((kept) => kept.number)).toEqual([1, 2]);
    expect(shown.leftOut).toBe(false);
  });
});
