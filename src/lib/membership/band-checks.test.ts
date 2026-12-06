import { describe, expect, it } from "vitest";
import { isUndated, showsOutsideMembers, showsTouched, type BandShowFact, type MemberFact } from "./band-checks";

const show = (id: number, year: number | null, month: number | null = null, day: number | null = null): BandShowFact => ({ id, dateYear: year, dateMonth: month, dateDay: day });
const member = (personId: number, from: number | null, to: number | null): MemberFact => ({ personId, dateYear: from, dateMonth: null, dateDay: null, dateEndYear: to, dateEndMonth: null, dateEndDay: null });
const band = { isHunterBand: false, hunterId: null };
const shows = [show(1, 1976), show(2, 1978, 5), show(3, 1980, 2, 4), show(4, null)];

describe("showsOutsideMembers", () => {
  it("lists the shows no member's dates reach; an undated member and an unknown date reach all", () => {
    expect(showsOutsideMembers(shows, [member(1, 1977, 1979)], band).map((s) => s.id)).toEqual([1, 3]);
    expect(showsOutsideMembers(shows, [member(1, 1977, 1979), member(2, null, null)], band)).toEqual([]);
  });
  it("lists every show when the band has no member", () => {
    expect(showsOutsideMembers(shows, [], band)).toHaveLength(4);
  });
  it("does not list a show of Hunter's own band when Hunter is a member", () => {
    expect(showsOutsideMembers(shows, [member(7, 1990, 1991)], { isHunterBand: true, hunterId: 7 })).toEqual([]);
  });
});

describe("showsTouched", () => {
  it("counts the shows whose lineup differs after a date change", () => {
    expect(showsTouched(shows, [member(1, 1976, 1978)], [member(1, 1977, 1978)], band)).toBe(1);
  });
  it("counts nothing for a change that leaves each lineup as it was", () => {
    expect(showsTouched(shows, [member(1, 1970, 1990)], [member(1, 1960, 2000)], band)).toBe(0);
  });
  it("counts the shows of a new or a removed member", () => {
    expect(showsTouched(shows, [], [member(1, 1978, 1978)], band)).toBe(2);
    expect(showsTouched(shows, [member(1, 1978, 1978)], [], band)).toBe(2);
  });
  it("does not count a date change of Hunter at his own band", () => {
    const hunter = { isHunterBand: true, hunterId: 7 };
    expect(showsTouched(shows, [member(7, 1976, 1976)], [member(7, 1980, 1980)], hunter)).toBe(0);
  });
});

describe("isUndated", () => {
  it("is true only with no start and no end", () => {
    expect(isUndated(member(1, null, null))).toBe(true);
    expect(isUndated(member(1, 1977, null))).toBe(false);
  });
});
