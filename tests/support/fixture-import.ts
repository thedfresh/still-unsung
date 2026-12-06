import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import type { PrismaClient } from "@/generated/prisma/client";
import { createPrismaClient } from "@/lib/db";
import type { Settings } from "../../scripts/import-legacy/context";
import { runImport } from "../../scripts/import-legacy/index";
import { buildLegacyFixture, dropLegacyFixture, LEGACY_SCHEMA } from "./legacy-fixture";
import { TEST_NAME_FIXES } from "./name-fixes-fixture";

/** The settings of a test run of the import: invented keys and accounts, the invented reviewed list. */
export const TEST_IMPORT_SETTINGS: Settings = {
  zotero: { legacySetlistList: "TESTKEY1", gdsets: "TESTKEY2", whitegum: "TESTKEY3" },
  curatorEmail: "curator@example.test",
  agentEmail: "agent@example.test",
  nameFixes: TEST_NAME_FIXES,
};

/**
 * One whole legacy import against the small invented copy of the old database (a schema of the
 * test database). `run` builds the copy and imports it; `end` drops the copy and closes everything.
 */
export function fixtureImport() {
  const prisma: PrismaClient = createPrismaClient(process.env.DATABASE_URL ?? "");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  let outputDir = "";
  return {
    prisma,
    async run(settings: Partial<Settings>) {
      await client.connect();
      await buildLegacyFixture(client);
      outputDir = await mkdtemp(path.join(tmpdir(), "import-legacy-"));
      return runImport({ legacyPool: pool, legacySchema: LEGACY_SCHEMA, db: prisma, settings: { ...TEST_IMPORT_SETTINGS, ...settings }, outputDir });
    },
    /** A file the run wrote: "report.md", "report.json" … */
    output: (name: string) => readFile(path.join(outputDir, name), "utf8"),
    outputDir: () => outputDir,
    async end() {
      await dropLegacyFixture(client);
      await client.end();
      await pool.end();
      await prisma.$disconnect();
      await rm(outputDir, { recursive: true, force: true });
    },
  };
}
