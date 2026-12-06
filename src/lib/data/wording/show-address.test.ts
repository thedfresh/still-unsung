import { describe, expect, it } from "vitest";
import { showAddressWords } from "./evidence";

describe("showAddressWords", () => {
  it("says the address will say the page was removed, and says nothing for a show with no address", () => {
    expect(showAddressWords("1980-11-14")).toBe("Its address /shows/1980-11-14 will then say the page was removed.");
    expect(showAddressWords(null)).toBeNull();
  });
});
