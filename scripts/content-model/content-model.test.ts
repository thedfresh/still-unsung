import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildContentModelJson, CONTENT_MODEL_PATH } from "./generate.ts";

describe("content model", () => {
  it("matches the Prisma schema (run `npm run db:content-model` after a schema change)", () => {
    expect(readFileSync(CONTENT_MODEL_PATH, "utf8")).toBe(buildContentModelJson());
  });
});
