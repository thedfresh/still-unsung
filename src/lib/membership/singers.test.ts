import { describe, expect, it } from "vitest";
import type { LineupEntryFact, LineupPlace } from "./lineup";
import { singersOf, type SingersInput } from "./singers";

const NONE = { dateYear: null, dateMonth: null, dateDay: null, dateEndYear: null, dateEndMonth: null, dateEndDay: null };
const HUNTER = 1;
const MELTON = 2;
const GUS = 3;
const BAND = 10;

const entry = (over: Partial<LineupEntryFact>): LineupEntryFact => ({
  personId: MELTON,
  bandId: null,
  showId: null,
  setId: null,
  segmentId: null,
  absent: false,
  isHunter: false,
  ...NONE,
  ...over,
});

const at: LineupPlace = { bandId: BAND, isHunterBand: true, showId: 100, setId: 200, segmentId: 300, date: { dateYear: 1985, dateMonth: 6, dateDay: 1 } };

const input = (over: Partial<SingersInput>): SingersInput => ({
  vocals: [],
  defaultSingers: [MELTON],
  isSung: true,
  hunterId: HUNTER,
  lineup: [entry({ bandId: BAND, dateYear: 1984, dateEndYear: 1986 })],
  at,
  ...over,
});

describe("singersOf", () => {
  it("lets the vocal entries win over the default singer", () => {
    const vocals = [{ personId: GUS, role: "LEAD" as const }];
    expect(singersOf(input({ vocals }))).toEqual({ source: "vocal", people: vocals });
  });

  it("names the default singer when that person is in the lineup", () => {
    expect(singersOf(input({}))).toEqual({ source: "default", people: [{ personId: MELTON, role: "LEAD" }] });
  });

  it("falls back to Hunter when the default singer is not in the lineup", () => {
    const lineup = [entry({ bandId: BAND, dateYear: 1970, dateEndYear: 1972 })];
    expect(singersOf(input({ lineup }))).toEqual({ source: "hunter", people: [{ personId: HUNTER, role: "LEAD" }] });
  });
});
