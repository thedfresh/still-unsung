import { execFileSync } from "node:child_process";
import { config } from "dotenv";
import pg from "pg";
import { assertTestDatabase } from "../support/assert-test-database";
import { templateDatabaseName, workerDatabaseName, workerDatabaseUrl, WORKER_COUNT } from "../support/worker-database";

/**
 * Runs once before the database tests. The database in DATABASE_URL (or .env.test) is the template:
 * migrate it, then make one copy per Vitest worker. Each worker uses its own copy, so test files
 * run in parallel. The run drops the copies at the end. Every name ends in `_test`.
 */
export default async function setup(): Promise<() => Promise<void>> {
  config({ path: ".env.test", quiet: true });
  const templateUrl = process.env.DATABASE_URL;
  assertTestDatabase(templateUrl);
  const template = templateUrl as string;

  // Does nothing when the template is already up to date.
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: template },
    stdio: "pipe",
  });

  const names: string[] = [];
  for (let id = 1; id <= WORKER_COUNT; id++) {
    const name = workerDatabaseName(template, id);
    assertTestDatabase(workerDatabaseUrl(template, name));
    names.push(name);
  }

  // Connect to the "postgres" database: CREATE DATABASE ... TEMPLATE needs no other session on the template.
  const admin = new URL(template);
  admin.pathname = "/postgres";

  async function run(statements: string[]): Promise<void> {
    const client = new pg.Client({ connectionString: admin.toString() });
    await client.connect();
    try {
      for (const statement of statements) await client.query(statement);
    } finally {
      await client.end();
    }
  }

  const drop = names.map((name) => `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await run([...drop, ...names.map((name) => `CREATE DATABASE "${name}" TEMPLATE "${templateDatabaseName(template)}"`)]);

  return () => run(drop);
}
