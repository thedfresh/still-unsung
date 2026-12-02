import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runScan, SCANS } from "./copies.mjs";

// A planted copy in a scratch folder, scanned with the code setting and an empty baseline.
const code = `export function share(rows: { id: number; name: string }[], limit: number) {
  const kept = rows.filter((row) => row.id > 0 && row.name.length > 0);
  const sorted = kept.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  return sorted.slice(0, limit).map((row) => ({ key: String(row.id), label: row.name.trim() }));
}
`;

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

function plant(files: Record<string, string>) {
  dir = mkdtempSync(join(tmpdir(), "planted-copy-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const baseline = join(dir, "baseline.json");
  writeFileSync(baseline, JSON.stringify({ version: 1, fingerprints: {} }));
  const scan = { ...SCANS[0], paths: () => [dir!], ignore: [] };
  return { scan, baseline };
}

describe("copy detector", () => {
  it("fails on a planted copy that is not in the baseline", () => {
    const { scan, baseline } = plant({ "a.ts": code, "b.ts": code.replace("share", "again") });
    const { fresh } = runScan(scan, { baseline });
    expect(fresh.length).toBeGreaterThan(0);
  });

  it("--prune never adds a new copy to the baseline", () => {
    const { scan, baseline } = plant({ "a.ts": code, "b.ts": code.replace("share", "again") });
    runScan(scan, { baseline, update: true });
    expect(runScan(scan, { baseline }).fresh.length).toBeGreaterThan(0);
  });

  it("passes on code with no copy", () => {
    const { scan, baseline } = plant({ "a.ts": code });
    expect(runScan(scan, { baseline }).fresh).toEqual([]);
  });
});
