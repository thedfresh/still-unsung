import { describe, expect, it } from "vitest";
import { contextKind } from "./step-people.ts";

describe("contextKind (HSA-63)", () => {
  it("makes a place named for a school a campus, one named for a park a park, and leaves the rest", () => {
    expect(contextKind("Test State University")).toBe("campus");
    expect(contextKind("Test College")).toBe("campus");
    expect(contextKind("SUNY Testville")).toBe("campus");
    expect(contextKind("Test Park")).toBe("park");
    expect(contextKind("Test Hotel")).toBeNull();
  });
});
