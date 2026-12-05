import { describe, expect, it } from "vitest";
import type { LineupEntryFact, LineupPlace } from "./lineup";
import { isWholeRow, partSingers, singersOf, type SingerEntry, type SingersInput } from "./singers";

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

const vocal = (over: Partial<SingerEntry>): SingerEntry => ({ personId: GUS, role: "LEAD", passageId: null, scopeNote: null, ...over });
const BRIDGE = 50;

describe("singersOf", () => {
  it("lets a whole-row lead win over the default singer", () => {
    const vocals = [vocal({})];
    expect(singersOf(input({ vocals }))).toEqual({ source: "vocal", people: [{ personId: GUS, role: "LEAD" }] });
    expect(partSingers(vocals)).toEqual([]);
  });

  it("keeps the default singer when a known singer leads one passage only", () => {
    const vocals = [vocal({ passageId: BRIDGE })];
    expect(singersOf(input({ vocals }))).toEqual({ source: "default", people: [{ personId: MELTON, role: "LEAD" }] });
    expect(partSingers(vocals)).toEqual(vocals);
  });

  it("keeps the default singer when an unknown singer leads a described part only", () => {
    const vocals = [vocal({ personId: null, scopeNote: "last chorus" })];
    expect(singersOf(input({ vocals }))).toEqual({ source: "default", people: [{ personId: MELTON, role: "LEAD" }] });
    expect(partSingers(vocals)).toEqual(vocals);
  });

  it("falls back to Hunter, not to nobody, when the only lead is of one part", () => {
    const vocals = [vocal({ personId: null, passageId: BRIDGE })];
    expect(singersOf(input({ vocals, defaultSingers: [] }))).toEqual({ source: "hunter", people: [{ personId: HUNTER, role: "LEAD" }] });
  });

  it("names the whole-row lead and keeps the part-only lead as an extra when a row has both", () => {
    const part = vocal({ personId: MELTON, passageId: BRIDGE });
    const vocals = [part, vocal({})];
    expect(singersOf(input({ vocals }))).toEqual({ source: "vocal", people: [{ personId: GUS, role: "LEAD" }] });
    expect(partSingers(vocals)).toEqual([part]);
  });

  it("reads a blank description as the whole row", () => {
    expect(isWholeRow({ passageId: null, scopeNote: "  " })).toBe(true);
    expect(singersOf(input({ vocals: [vocal({ scopeNote: " " })] })).source).toBe("vocal");
  });

  it("keeps a harmony entry out of the song's singers", () => {
    const vocals = [vocal({ role: "HARMONY" })];
    expect(singersOf(input({ vocals })).source).toBe("default");
    expect(partSingers(vocals)).toEqual(vocals);
  });

  it("names the default singer when that person is in the lineup", () => {
    expect(singersOf(input({}))).toEqual({ source: "default", people: [{ personId: MELTON, role: "LEAD" }] });
  });

  it("falls back to Hunter when the default singer is not in the lineup", () => {
    const lineup = [entry({ bandId: BAND, dateYear: 1970, dateEndYear: 1972 })];
    expect(singersOf(input({ lineup }))).toEqual({ source: "hunter", people: [{ personId: HUNTER, role: "LEAD" }] });
  });
});
