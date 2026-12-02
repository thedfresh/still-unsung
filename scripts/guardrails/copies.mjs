// The copy detector (docs/CONVENTIONS.md, "Principles"). Runs jscpd twice: once on the code in
// src/ and scripts/, once on the tests with a looser setting. Each run compares the clones with
// its baseline file and fails on any clone that is not in it, so only new copies fail.
//
//   node scripts/guardrails/copies.mjs           check (part of `npm run build`)
//   node scripts/guardrails/copies.mjs --prune   shrink the baselines after you removed clones
//
// --prune never adds a clone: it rewrites a baseline only when the run found no new clone.
// A ticket that removes copies runs it and commits the smaller baseline.
import { execFileSync } from "node:child_process";
import { globSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = fileURLToPath(new URL("../..", import.meta.url));

// jscpd splits --ignore at commas, so each pattern is listed alone (no braces).
const TEST_FILES = ["**/*.test.ts", "**/*.test.tsx", "**/*.test.mjs", "**/*.spec.ts"];

/** The two scans. Paths are relative to the repository root. */
export const SCANS = [
  {
    name: "code",
    paths: () => ["src", "scripts"],
    minTokens: 35,
    minLines: 4,
    ignore: ["src/generated/**", ...TEST_FILES],
    baseline: `${here}copies-baseline-code.json`,
  },
  {
    // Tests repeat their set-up on purpose, so only long copies count.
    name: "tests",
    paths: () => [
      "tests",
      ...globSync(TEST_FILES, { cwd: root, exclude: ["node_modules/**", ".next/**"] })
        .filter((file) => !file.startsWith("tests/"))
        .sort(),
    ],
    minTokens: 70,
    minLines: 8,
    ignore: [],
    baseline: `${here}copies-baseline-tests.json`,
  },
];

/**
 * Runs one scan against its baseline. Returns the new clones (empty when there are none).
 * `cwd` and `baseline` can be changed for a test.
 */
export function runScan(scan, { cwd = root, baseline = scan.baseline, update = false } = {}) {
  const out = mkdtempSync(join(tmpdir(), "copies-"));
  try {
    const args = [
      ...scan.paths(),
      "--format", "typescript,tsx,javascript",
      "--min-tokens", String(scan.minTokens),
      "--min-lines", String(scan.minLines),
      "--baseline", baseline,
      "--reporters", "silent,json",
      "--output", out,
      "--no-tips",
      ...(scan.ignore.length ? ["--ignore", scan.ignore.join(",")] : []),
    ];
    execFileSync(`${root}node_modules/.bin/jscpd`, args, { cwd, stdio: "pipe" });
    const report = JSON.parse(readFileSync(join(out, "jscpd-report.json"), "utf8"));
    const fresh = report.duplicates.filter((clone) => clone.isNew);
    if (update && fresh.length === 0) {
      execFileSync(`${root}node_modules/.bin/jscpd`, [...args, "--update-baseline"], { cwd, stdio: "pipe" });
    }
    return { clones: report.duplicates.length, fresh };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

function place(file) {
  return `${file.name}:${file.startLoc.line}-${file.endLoc.line}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const prune = process.argv.includes("--prune");
  let failed = false;
  for (const scan of SCANS) {
    const { clones, fresh } = runScan(scan, { update: prune });
    const known = Object.keys(JSON.parse(readFileSync(scan.baseline, "utf8")).fingerprints).length;
    console.log(
      `Copy detector, ${scan.name} (${scan.minTokens} tokens, ${scan.minLines} lines): ` +
        `${clones} clones, ${known} in the baseline, ${fresh.length} new.`,
    );
    for (const clone of fresh) {
      console.error(`  new copy: ${place(clone.firstFile)} = ${place(clone.secondFile)} (${clone.lines} lines)`);
    }
    if (fresh.length) failed = true;
  }
  if (failed) {
    console.error(
      "Copied code found. Move the shared part into one module and call it from both places" +
        " (docs/CONVENTIONS.md, principle 2). Paths are relative to the scanned folder.",
    );
    process.exit(1);
  }
}
