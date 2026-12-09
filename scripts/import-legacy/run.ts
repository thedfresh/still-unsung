import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../../src/generated/prisma/client.ts";
import { runImport } from "./index.ts";
import { readImportRulesFile } from "../../prisma/seed/index.ts";
import { readLyricsFile } from "./lyrics-file.ts";
import { readRecordingsFile } from "../recordings/import-plan.ts";
import { loadNameFixes } from "./name-fixes.ts";
import { assertOutsideRepo, assertSafeTarget, readSettings } from "./settings.ts";

// Usage: npm run db:import-legacy
// Reads the old copy (LEGACY_DATABASE_URL, read only) and rebuilds the database in DATABASE_URL.
// See the README, "Import from the old database".
const settings = readSettings(process.env);
assertSafeTarget(settings.targetUrl, settings.legacyUrl);
assertOutsideRepo(settings.outputDir, path.resolve(import.meta.dirname, "../.."));
// The reviewed list names old records and repeats old notes, so it lives outside this public repository.
assertOutsideRepo(settings.nameFixesFile, path.resolve(import.meta.dirname, "../.."), "IMPORT_NAME_FIXES_FILE");
const nameFixes = await loadNameFixes(settings.nameFixesFile);
// HSA-219: the agent import rules are policy, kept in a private file outside this repository.
if (settings.importRulesFile) assertOutsideRepo(settings.importRulesFile, path.resolve(import.meta.dirname, "../.."), "IMPORT_RULES_FILE");
const importRules = await readImportRulesFile(process.env);
// HSA-396: the lyric texts are private, kept in a file outside this repository.
if (settings.lyricsFile) assertOutsideRepo(settings.lyricsFile, path.resolve(import.meta.dirname, "../.."), "IMPORT_LYRICS_FILE");
const lyrics = await readLyricsFile(settings.lyricsFile);
// HSA-465: the archive items are private data, kept in a file outside this repository.
if (settings.recordingsFile) assertOutsideRepo(settings.recordingsFile, path.resolve(import.meta.dirname, "../.."), "IMPORT_RECORDINGS_FILE");
const recordings = await readRecordingsFile(settings.recordingsFile);

const legacyPool = new pg.Pool({
  connectionString: settings.legacyUrl,
  // Read only: the script never writes to the old copy.
  options: "-c default_transaction_read_only=on",
});
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: settings.targetUrl }) });
try {
  const { unaccounted, unmatchedFixes, reportPath } = await runImport({
    legacyPool,
    legacySchema: settings.legacySchema,
    db,
    settings: { ...settings, nameFixes, importRules, lyrics, recordings },
    outputDir: settings.outputDir,
  });
  console.log(`Import done. Report: ${reportPath}`);
  if (unaccounted > 0) {
    console.error(`${unaccounted} old rows are not accounted for. Read the report.`);
    process.exitCode = 1;
  }
  // HSA-205: a reviewed fix that matched nothing fails the run, like an unaccounted row.
  if (unmatchedFixes > 0) {
    console.error(`${unmatchedFixes} reviewed fixes matched nothing. Read the report.`);
    process.exitCode = 1;
  }
} finally {
  await db.$disconnect();
  await legacyPool.end();
}
