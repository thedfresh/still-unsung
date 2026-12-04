import { describe, expect, it } from "vitest";
import { inheritedLineup, type NamedEntryFact } from "./inherited";
import type { LineupPlace } from "./lineup";

const at: LineupPlace = { bandId: 1, isHunterBand: false, showId: 10, setId: 20, segmentId: null, date: { dateYear: 1980, dateMonth: null, dateDay: null } };
const entry = (personId: number, name: string, where: { showId?: number; setId?: number }, absent = false): NamedEntryFact => ({
  name,
  personId,
  bandId: null,
  showId: where.showId ?? null,
  setId: where.setId ?? null,
  segmentId: null,
  absent,
  isHunter: false,
  dateYear: null,
  dateMonth: null,
  dateDay: null,
  dateEndYear: null,
  dateEndMonth: null,
  dateEndDay: null,
});
const members = [
  { personId: 1, name: "Ann" },
  { personId: 2, name: "Ben" },
];

describe("inheritedLineup", () => {
  it("is the band's members when nothing else is set", () => {
    expect(inheritedLineup(members, [], at).map((p) => p.name)).toEqual(["Ann", "Ben"]);
  });

  it("drops a member absent at the show or the set, and adds the guests of both", () => {
    const entries = [entry(1, "Ann", { showId: 10 }, true), entry(3, "Cy", { showId: 10 }), entry(4, "Di", { setId: 20 }), entry(2, "Ben", { setId: 20 }, true)];
    expect(inheritedLineup(members, entries, at).map((p) => p.name)).toEqual(["Cy", "Di"]);
  });

  it("lets the set bring back a member the show took out", () => {
    const entries = [entry(1, "Ann", { showId: 10 }, true), entry(1, "Ann", { setId: 20 })];
    expect(inheritedLineup(members, entries, at).map((p) => p.name)).toEqual(["Ann", "Ben"]);
  });

  it("has no members when the set has no band, but keeps the guests", () => {
    expect(inheritedLineup(members, [entry(3, "Cy", { showId: 10 })], { ...at, bandId: null }).map((p) => p.name)).toEqual(["Cy"]);
  });
});
