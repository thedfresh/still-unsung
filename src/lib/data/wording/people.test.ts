import { describe, expect, it } from "vitest";
import { bandShowsText, appearanceRoleText, bandLabel, bandSummary, bandsText, instrumentsText, personRolesText, personSummary } from "@/lib/data/wording";

describe("the person page's words (HSA-388)", () => {
  it("words a part on an appearances row, with the certainty after it", () => {
    expect(appearanceRoleText("member", "CONFIRMED")).toBe("Member");
    expect(appearanceRoleText("guest", "POSSIBLE")).toBe("Guest, possible");
  });

  it("words the instruments, the bands and the roles as plain words", () => {
    expect(instrumentsText([])).toBe("");
    expect(instrumentsText(["guitar"])).toBe("guitar");
    expect(instrumentsText(["guitar", "bass", "flute"])).toBe("guitar, bass and flute");
    expect(bandsText(1)).toBe("1 band");
    expect(bandsText(3)).toBe("3 bands");
    expect(personRolesText(0, 0)).toBe("");
    expect(personRolesText(2, 1)).toBe("2 as a member, 1 as a guest");
    expect(personRolesText(0, 1)).toBe("1 as a guest");
    expect(personRolesText(3, 0)).toBe("3 as a member");
  });

  it("leaves a zero part out of the summary and uses one instrument list", () => {
    const base = { name: "Test Person", instruments: ["guitar", "vocals", "bass", "mandolin"], first: "May 1977", last: "June 1978" };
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

describe("the shows on a band's card", () => {
  it("counts the shows, and names the sessions of a band with no counted show", () => {
    expect(bandShowsText(3, ["Studio Session"])).toBe("3 shows");
    expect(bandShowsText(0, ["Studio Session"])).toBe("1 studio session");
    expect(bandShowsText(0, ["Interview", "Interview"])).toBe("2 interviews");
    expect(bandShowsText(0, ["Interview", "Studio Session"])).toBe("2 studio sessions and interviews");
  });
});
