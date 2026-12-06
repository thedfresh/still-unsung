import { describe, expect, it } from "vitest";
import { appearanceRoleText, bandsText, instrumentsText, personRolesText } from "@/lib/data/wording";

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
});
