import { config } from "dotenv";
import { assertTestDatabase } from "../support/assert-test-database";
import { workerDatabaseName, workerDatabaseUrl } from "../support/worker-database";

// Database tests read .env.test, never .env. A value already in the environment (CI) wins.
config({ path: ".env.test", quiet: true });

// Most database tests apply as an agent, so the setting is on here; a test of the setting changes it.
process.env.AGENT_SELF_APPLY = "true";

// The address in the settings names the template database. Each worker uses its own copy of it
// (tests/db/global-setup.ts), so test files can run in parallel.
assertTestDatabase(process.env.DATABASE_URL);
// A worker runs many files in one process, so the first file's change stays in the environment:
// keep the template address in its own variable.
process.env.TEMPLATE_DATABASE_URL ??= process.env.DATABASE_URL;
const template = process.env.TEMPLATE_DATABASE_URL as string;
const workerId = Number(process.env.VITEST_POOL_ID ?? "1");
process.env.DATABASE_URL = workerDatabaseUrl(template, workerDatabaseName(template, workerId));
assertTestDatabase(process.env.DATABASE_URL);
