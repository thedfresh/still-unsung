import { describe, expect, it } from "vitest";
import { assertTestDatabase } from "./assert-test-database";

const base = "postgresql://user:pass@localhost:5433";

describe("assertTestDatabase", () => {

  it("refuses the dev, staging and production databases", () => {
    for (const name of ["still_unsung_dev", "still_unsung_staging", "still_unsung"]) {
      expect(() => assertTestDatabase(`${base}/${name}`)).toThrow(/not a test database/);
    }
  });
});
