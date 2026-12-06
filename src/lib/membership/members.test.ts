import { describe, expect, it } from "vitest";
import type { LineupEntryFact } from "./lineup";
import { entryRole, hunterSatOut, membersOn } from "./members";

const NONE = { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null };
const entry = (over: Partial<LineupEntryFact>): LineupEntryFact => ({ personId: 1, bandId: 10, showId: null, setId: null, segmentId: null, absent: false, isHunter: false, ...NONE, ...over });
const band = { bandId: 10, isHunterBand: false };
const date = { dateYear: 1988, dateMonth: 3, dateDay: 20 };
const same = (row: LineupEntryFact) => row;

describe("membersOn", () => {
  it("keeps the band's members whose dates cover the show, and drops the others", () => {
    const inside = entry({ personId: 1, dateYear: 1980 });
    const ended = entry({ personId: 2, dateYear: 1980, dateEndYear: 1982 });
    const other = entry({ personId: 3, bandId: 99, dateYear: 1980 });
    const late = entry({ personId: 4, dateYear: 1990 });
    expect(membersOn([inside, ended, other, late], same, band, date)).toEqual([inside]);
  });

  it("leaves out an absent row and any row that is not at band level", () => {
    const absent = entry({ personId: 1, absent: true });
    const onShow = entry({ personId: 2, bandId: null, showId: 5 });
    expect(membersOn([absent, onShow], same, band, date)).toEqual([]);
  });

  it("keeps Hunter at his own band whatever his member dates say", () => {
    const hunter = entry({ personId: 7, isHunter: true, dateYear: 1975, dateEndYear: 1976 });
    expect(membersOn([hunter], same, { bandId: 10, isHunterBand: true }, date)).toEqual([hunter]);
    expect(membersOn([hunter], same, band, date)).toEqual([]);
  });

  it("reads a row through the accessor", () => {
    const rows = [{ fact: entry({ dateYear: 1980 }), label: "a" }];
    expect(membersOn(rows, (row) => row.fact, band, date)).toEqual(rows);
  });
});

describe("entryRole", () => {
  const base = { personId: 1, absent: false, memberOverride: null };
  it("is absent for an absent entry, whatever else it says", () => {
    expect(entryRole({ ...base, absent: true, memberOverride: "MEMBER" }, new Set([1]))).toBe("absent");
  });
  it("lets the hand override decide, then the members", () => {
    expect(entryRole({ ...base, memberOverride: "MEMBER" }, new Set())).toBe("member");
    expect(entryRole({ ...base, memberOverride: "GUEST" }, new Set([1]))).toBe("guest");
    expect(entryRole(base, new Set([1]))).toBe("member");
    expect(entryRole(base, new Set([2]))).toBe("guest");
  });
});

describe("hunterSatOut (items 125, 153)", () => {
  it("is true only for an absent line for Hunter", () => {
    expect(hunterSatOut([{ isHunter: true, role: "absent" }])).toBe(true);
    expect(hunterSatOut([{ isHunter: false, role: "absent" }, { isHunter: true, role: "member" }])).toBe(false);
    expect(hunterSatOut([{ role: "absent" }])).toBe(false);
    expect(hunterSatOut([])).toBe(false);
  });
});
