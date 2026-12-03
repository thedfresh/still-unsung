import { describe, expect, it } from "vitest";
import { personSortName } from "./person-list";


describe("personSortName", () => {
  it("puts the last name first, and keeps a name with no parts whole", () => {
    expect(personSortName("Jane Roe", "Jane", "Roe")).toBe("Roe Jane");
    expect(personSortName("Audience", null, null)).toBe("Audience");
    expect(personSortName("Cher", null, "Cher")).toBe("Cher");
  });
});
