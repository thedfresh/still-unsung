import { describe, expect, it } from "vitest";
import { buildHealthReport, parseLiveRelease } from "@/lib/health";

describe("buildHealthReport", () => {
  it("keeps the old shape when no release is known", () => {
    expect(buildHealthReport(true, "0.1.0")).toEqual({
      report: { status: "ok", version: "0.1.0", checks: { database: "ok" } },
      httpStatus: 200,
    });
  });

  it("adds the live release tag and commit", () => {
    const release = { tag: "release-2026-12-10", commit: "a".repeat(40) };
    expect(buildHealthReport(true, "0.1.0", release).report.release).toEqual(release);
  });

  it("fails with 503 when the database is down", () => {
    expect(buildHealthReport(false, "0.1.0").httpStatus).toBe(503);
  });
});

describe("parseLiveRelease", () => {
  it("reads the file a deploy writes", () => {
    const text = JSON.stringify({ tag: "release-2026-12-10.2", commit: "b".repeat(40) });
    expect(parseLiveRelease(text)).toEqual({ tag: "release-2026-12-10.2", commit: "b".repeat(40) });
  });

  it("returns null for a missing, broken or incomplete file", () => {
    expect(parseLiveRelease(null)).toBeNull();
    expect(parseLiveRelease("not json")).toBeNull();
    expect(parseLiveRelease('{"tag":"release-2026-12-10"}')).toBeNull();
  });
});
