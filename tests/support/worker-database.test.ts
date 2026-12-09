import { describe, expect, it } from "vitest";
import { assertTestDatabase } from "./assert-test-database";
import { workerDatabaseName, workerDatabaseUrl } from "./worker-database";

describe("worker database names", () => {
  const template = "postgresql://u:p@localhost:5433/still_unsung_test";

  it("makes one name per worker that still ends in _test", () => {
    expect(workerDatabaseName(template, 2)).toBe("still_unsung_test_w2_test");
    const url = workerDatabaseUrl(template, workerDatabaseName(template, 2));
    expect(url).toBe("postgresql://u:p@localhost:5433/still_unsung_test_w2_test");
    expect(() => assertTestDatabase(url)).not.toThrow();
  });
});
