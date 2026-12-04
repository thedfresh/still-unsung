import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// HSA-324: the editor of a record is at `/admin/<kind>/<id>`. No admin link points at `/edit`.
// The one place that names the old address is the permanent redirect in `next.config.ts`.

const ADMIN_EDIT_LINK = /\/admin\/[^\s"'`]*\/edit(?![\w-])/;

describe("admin links (HSA-324)", () => {
  it("point at the bare address of a record, never at /edit", () => {
    const files = ["src/**/*.{ts,tsx}"].flatMap((pattern) => globSync(pattern)).filter((file) => !file.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(100);
    const found = files.flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) => (ADMIN_EDIT_LINK.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : [])),
    );
    expect(found).toEqual([]);
  });
});
