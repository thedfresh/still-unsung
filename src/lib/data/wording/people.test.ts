import { describe, expect, it } from "vitest";
import { bandSummary, membersText, personSummary, showsText } from "@/lib/data/wording";

describe("counts in words", () => {
  it("handles none, one and many", () => {
    expect(showsText(0)).toBe("No shows");
    expect(showsText(1)).toBe("1 show");
    expect(showsText(4)).toBe("4 shows");
    expect(membersText(1)).toBe("1 member");
  });
});

describe("bandSummary", () => {
  const base = { name: "The Band", isHunterBand: true, members: 3, totalShows: 4, first: "May 1, 1977", last: "June 2, 1979" };

  it("says what the archive records for a Hunter band", () => {
    expect(bandSummary(base)).toBe(
      "The Band is one of Robert Hunter's own bands. The archive lists 3 members. The archive records 4 shows by the band, from May 1, 1977 to June 2, 1979.",
    );
  });

  it("names a band he sat in with, and a band with no show", () => {
    expect(bandSummary({ ...base, isHunterBand: false, members: 0, totalShows: 0, first: null, last: null })).toBe(
      "The Band is a band that Robert Hunter sat in with. The archive records no show by the band yet.",
    );
  });
});

describe("personSummary", () => {
  it("gives the instruments, the shows and the split of member and guest", () => {
    const text = personSummary({ name: "Jane Roe", instruments: ["bass"], asMember: 3, asGuest: 1, totalShows: 4, first: "May 1, 1977", last: "June 2, 1979" });
    expect(text).toBe("Jane Roe plays bass. The archive records 4 shows with them, from May 1, 1977 to June 2, 1979. Of those, 3 as a member of a band and 1 as a guest.");
  });

  it("does not claim an instrument when none is known", () => {
    expect(personSummary({ name: "Jane Roe", instruments: [], asMember: 0, asGuest: 0, totalShows: 0, first: null, last: null })).toBe(
      "Jane Roe appears in the archive. The archive records no show with them yet.",
    );
  });
});
