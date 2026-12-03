import { describe, expect, it } from "vitest";
import { sortName } from "./names";

describe("sortName", () => {
  it("drops a leading The, A or An", () => {
    expect(sortName("The Band")).toBe("band");
    expect(sortName("A Day in the Life")).toBe("day in the life");
    expect(sortName("An Evening")).toBe("evening");
  });
});
