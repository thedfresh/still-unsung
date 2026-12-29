import { describe, expect, it } from "vitest";
import { appearanceRoleText, bandLabel, bandSummary, countLabel, instrumentsText, personRolesText, personSummary, placeSummary, nameUseText } from "@/lib/data/wording";

const day = (year: number, month: number | null, dayOfMonth: number | null, extra: Partial<{ dateAsWritten: string | null; dateCertainty: string }> = {}) => ({
  dateYear: year,
  dateMonth: month,
  dateDay: dayOfMonth,
  dateEndYear: null,
  dateEndMonth: null,
  dateEndDay: null,
  dateAsWritten: null,
  dateCertainty: "CONFIRMED",
  ...extra,
});

describe("the person page's words (HSA-388)", () => {
  it("words a part on an appearances row, with the certainty after it", () => {
    expect(appearanceRoleText("member", "CONFIRMED")).toBe("Member");
    expect(appearanceRoleText("guest", "POSSIBLE")).toBe("Guest, possible");
  });

  it("words the instruments, the bands and the roles as plain words", () => {
    expect(instrumentsText([])).toBe("");
    expect(instrumentsText(["guitar"])).toBe("guitar");
    expect(instrumentsText(["guitar", "bass", "flute"])).toBe("guitar, bass and flute");
    expect(countLabel("Bands", 1)).toBe("Band");
    expect(countLabel("Bands", 3)).toBe("Bands");
    expect(personRolesText(0, 0)).toBe("");
    expect(personRolesText(2, 1)).toBe("2 as a member, 1 as a guest");
    expect(personRolesText(0, 1)).toBe("as a guest");
    expect(personRolesText(3, 0)).toBe("as a member");
  });

  it("leaves a zero part out of the summary and uses one instrument list", () => {
    const base = { name: "Test Person", instruments: ["guitar", "vocals", "bass", "mandolin"], first: day(1977, 5, null), last: day(1978, 6, null) };
    const both = personSummary({ ...base, totalShows: 10, asMember: 8, asGuest: 2 });
    expect(both).toContain("plays guitar, vocals, bass and mandolin.");
    expect(both).toContain("Of those, 8 as a member of a band and 2 as a guest.");
    const some = personSummary({ ...base, totalShows: 10, asMember: 8, asGuest: 0 });
    expect(some).toContain("Of those, 8 as a member of a band.");
    expect(some).not.toContain("0 as");
    const all = personSummary({ ...base, totalShows: 8, asMember: 8, asGuest: 0 });
    expect(all).not.toContain("Of those");
  });
});

describe("what a band is to Hunter", () => {
  const facts = { name: "Test Act", totalShows: 0, first: null, last: null };

  it("says that an act only shared a bill, never that he sat in", () => {
    const act = { isHunterBand: false, billAct: true };
    expect(bandLabel(act)).toBe("Act on the same bill");
    expect(bandSummary({ ...facts, ...act })).toBe("Test Act shared a bill with Robert Hunter. The archive records no show where he played with them.");
  });

  it("keeps the words for a band he sat in with, and gives his own bands no label", () => {
    expect(bandLabel({ isHunterBand: false, billAct: false })).toBe("Band he sat in with");
    expect(bandSummary({ ...facts, isHunterBand: false, billAct: false })).toMatch(/^Test Act is a band that Robert Hunter sat in with\./);
    expect(bandLabel({ isHunterBand: true, billAct: false })).toBeUndefined();
  });
});

describe("a date in the summary sentence of a person, a band and a place (item 225)", () => {
  const person = { name: "Test Person", instruments: [], asMember: 1, asGuest: 0 };
  const band = { name: "Test Band", isHunterBand: true, billAct: false };
  const place = { name: "Test Hall", kind: "hall", isVenue: true, parent: null };

  it("says 'on' only before a full day", () => {
    const one = (date: ReturnType<typeof day>) => ({ totalShows: 1, first: date, last: date });
    expect(personSummary({ ...person, ...one(day(1963, 5, 17)) })).toContain("one show with them, on May 17, 1963.");
    expect(personSummary({ ...person, ...one(day(1963, null, null, { dateAsWritten: "Summer 1963" })) })).toContain("one show with them, in Summer 1963.");
    expect(personSummary({ ...person, ...one(day(1961, 7, null, { dateCertainty: "POSSIBLE" })) })).toContain("one show with them, possibly in July 1961.");
    expect(bandSummary({ ...band, ...one(day(1963, 5, null)) })).toContain("one show by the band, in May 1963.");
    expect(placeSummary({ ...place, ...one(day(1963, null, null, { dateAsWritten: "Summer 1963" })) })).toContain("one show at it, in Summer 1963.");
    expect(placeSummary({ ...place, ...one(day(1961, 7, 4, { dateCertainty: "POSSIBLE" })) })).toContain("one show at it, possibly on July 4, 1961.");
  });

  it("words the span of many shows, and the name use of a place", () => {
    expect(bandSummary({ ...band, totalShows: 3, first: day(1977, 5, 1), last: day(1978, 6, 2) })).toContain("3 shows by the band, from May 1, 1977 to June 2, 1978.");
    expect(nameUseText({ name: "Hall", main: true, shows: 1, first: day(1963, 5, null), last: day(1963, 5, null) })).toBe("Used at one show, in May 1963.");
    expect(nameUseText({ name: "Hall", main: true, shows: 2, first: day(1963, 5, 1), last: day(1964, 5, 1) })).toBe("Used at 2 shows, from May 1, 1963 to May 1, 1964.");
  });
});
