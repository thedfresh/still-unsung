import { describe, expect, it } from "vitest";
import { BAND_GROUPS, bandKindLine, groupCountWords, mainRole, PERSON_GROUPS, personKindLine, roleGroups, roleLine, type FoundGroup } from "./role-groups";

const rows = (n: number) => Array.from({ length: n }, (_, at) => ({ key: `r-${at}`, label: `Row ${at}`, detail: "", href: null }));
const found = (count: number, years?: FoundGroup["years"]): FoundGroup => ({ count, rows: rows(count), years });

describe("the role groups of a person (HSA-536)", () => {
  it("keeps the four main groups even when empty, in order, and adds another only when it has rows", () => {
    const groups = roleGroups({ recorded: found(3), sang: found(0), authored: found(1) }, PERSON_GROUPS);
    expect(groups.map((group) => group.title)).toEqual(["Recorded", "Played in the lineup", "Named in notes or page text", "Credited on a song", "Author of a source"]);
    expect(groups.map(groupCountWords)).toEqual(["3", "none", "none", "none", "1"]);
  });

  it("names a taper by the group with the most links, and builds the role line from its shows", () => {
    const groups = roleGroups({ recorded: found(3, { first: 1978, last: 1985 }), credited: found(1) }, PERSON_GROUPS);
    expect(personKindLine(groups)).toBe("Person · taper");
    expect(roleLine(mainRole(groups)?.group ?? null, false)).toBe("Recorded 3 shows · 1978–1985 · no page text yet");
    expect(roleLine(mainRole(groups)?.group ?? null, true)).toBe("Recorded 3 shows · 1978–1985");
  });

  it("takes the first group in order on a tie, and says one year once", () => {
    const groups = roleGroups({ lineup: found(1, { first: 1977, last: 1977 }), recorded: found(1) }, PERSON_GROUPS);
    expect(mainRole(groups)?.role).toBe("taper");
    expect(roleLine(groups.find((group) => group.key === "lineup") ?? null, true)).toBe("Played at 1 show · 1977");
  });

  it("reads a person with no links as a plain person", () => {
    const groups = roleGroups({}, PERSON_GROUPS);
    expect(personKindLine(groups)).toBe("Person");
    expect(roleLine(mainRole(groups)?.group ?? null, false)).toBe("No links yet · no page text yet");
  });
});

describe("the role groups of a band (HSA-536)", () => {
  it("puts the band's shows first, and the kind line says when it is one of Hunter's", () => {
    const groups = roleGroups({ named: found(2), shows: found(5, { first: 1977, last: 1978 }) }, BAND_GROUPS);
    expect(groups.map((group) => group.key)).toEqual(["shows", "named"]);
    expect(roleLine(groups[0], false)).toBe("5 shows · 1977–1978 · no page text yet");
    expect(bandKindLine(true)).toBe("Band · one of Hunter's bands");
    expect(bandKindLine(false)).toBe("Band");
  });
});
