import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Pool } from "pg";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { Ctx, Legacy, applyCreatedDates, type Settings } from "./context.ts";
import { seedImportRulesPage } from "../../prisma/seed/index.ts";
import { seedFixedPeople, seedLists, seedSources, seedUsers } from "./lists.ts";
import { collectMergeProposals, writeProposals } from "./proposals.ts";
import { unmatchedFixes } from "./name-fixes.ts";
import { writeReport } from "./report.ts";
import { runStressTests } from "./stress.ts";
import { applyReviewedActions } from "./step-actions.ts";
import { importAlbums } from "./step-albums.ts";
import { importBills } from "./step-bills.ts";
import { importSegmentFixes } from "./step-fixes.ts";
import { flushEvidence, flushNotes, importLinks, importRecordingCandidates } from "./step-evidence.ts";
import { importArchiveRecordings } from "./step-recordings.ts";
import { importLineups } from "./step-lineups.ts";
import { importBands, importPeople, importPlaces } from "./step-people.ts";
import { importSegments } from "./step-segments.ts";
import { importSlugs } from "./step-slugs.ts";
import { importInterviews, importShows } from "./step-shows.ts";
import { importWorks } from "./step-works.ts";
import { importLyrics } from "./step-lyrics.ts";
import { findOrderTies } from "../../src/lib/data/shows/show-times.ts";
import { markedMessage, markerDate } from "../../src/lib/data/source-of-truth/marker.ts";
import { ruleReport } from "../../src/lib/data/rules/index.ts";

// The legacy import (HSA-37): reads the old database copy, writes the new schema, never
// classifies. Each run empties the target and rebuilds it (item 49); there is no upsert.
// The order follows plan section 1: each step reads only the old copy and the steps before it.

export interface ImportOptions {
  legacyPool: Pool;
  legacySchema: string;
  db: PrismaClient;
  settings: Settings;
  outputDir: string;
}

/** Empty every table except the migration history. The caller has checked the target name. */
export async function emptyTarget(db: PrismaClient): Promise<void> {
  const rows = await db.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const names = rows.map((row) => `"${row.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
}

export async function runImport(options: ImportOptions): Promise<{ unaccounted: number; unmatchedFixes: number; reportPath: string }> {
  const startedAt = new Date();
  // HSA-429: the first thing the run does. A marked database is never emptied, whatever its name.
  const markedAt = await markerDate(options.db);
  if (markedAt) throw new Error(markedMessage(markedAt));
  const legacy = await Legacy.open(options.legacyPool, options.legacySchema);
  const ctx = new Ctx(legacy, options.db, options.settings);

  await emptyTarget(options.db);

  // 1. Lists, fixed records, users and the three sources.
  await seedLists(ctx);
  // HSA-219: the agent import rules page, from the private file when it is set.
  const rulesPage = await seedImportRulesPage(options.db, options.settings.importRules);
  ctx.line("Agent import rules page", `${rulesPage}, ${options.settings.importRules ? "from IMPORT_RULES_FILE" : "with the placeholder: IMPORT_RULES_FILE is not set"}`);
  await seedFixedPeople(ctx);
  await seedUsers(ctx);
  await seedSources(ctx);
  // 2. People, bands, places.
  await importPeople(ctx);
  await importBands(ctx);
  await importPlaces(ctx);
  // 3. Works, with credits, singers and suites.
  await importWorks(ctx);
  // HSA-396: the lyric texts from the private file, when it is set.
  await importLyrics(ctx);
  // 4. Shows, sets, segments, then who sang and played.
  await importShows(ctx);
  const solo = await importSegments(ctx);
  await importInterviews(ctx);
  await importLineups(ctx, solo);
  await importBills(ctx);
  await importSegmentFixes(ctx);
  // 5 and 6. Recording candidates (a private file: no recording is made), outside IDs, albums.
  await importRecordingCandidates(ctx, options.outputDir);
  await importLinks(ctx);
  // HSA-465: the recordings of the archive items, from the private file when it is set.
  await importArchiveRecordings(ctx, options.settings.recordings);
  await importAlbums(ctx);
  await flushEvidence(ctx);
  // Save rule 5: no two shows tie on date and time without distinct orders. The save's own check.
  const ties = await findOrderTies(options.db, "all");
  if (ties.length > 0) throw new Error(`The import left shows that tie on date and time: ${ties.join(" ")}`);
  // 7a. Slugs by the save's rule (HSA-299); the old slugs are already in the addresses.
  await importSlugs(ctx);
  // 7 and 8. Notes with their backlinks, then the addresses.
  await flushNotes(ctx);
  ctx.line("Creation dates", `${await applyCreatedDates(ctx)} records carry the old created_at`);
  // HSA-329: the reviewed merges and moves, last, through the shared save.
  await applyReviewedActions(ctx);
  // HSA-297: fresh statistics for the planner, now that every table is filled.
  await options.db.$executeRawUnsafe("ANALYZE");
  ctx.line("Statistics", "ANALYZE ran on the whole database");

  await collectMergeProposals(ctx);
  const proposalFiles = await writeProposals(ctx, options.outputDir);
  const stress = await runStressTests(ctx);
  await mkdir(options.outputDir, { recursive: true });
  await writeFile(path.join(options.outputDir, "place-chains.tsv"), `${stress.placeChains.join("\n")}\n`);
  // HSA-205: every reviewed-list entry the import never used.
  const unmatched = unmatchedFixes(options.settings.nameFixes, ctx.fixUse);
  // Every save rule over the whole database, listed beside the unmapped rows.
  const rules = await ruleReport(options.db);
  const { unaccounted } = await writeReport(ctx, options.outputDir, { startedAt, proposalFiles, stress: stress.results, unmatchedFixes: unmatched, rules });
  return { unaccounted, unmatchedFixes: unmatched.length, reportPath: path.join(options.outputDir, "report.md") };
}
