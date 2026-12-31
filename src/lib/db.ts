import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { SAVE_TRANSACTION_TIMEOUT_MS } from "@/lib/data/changes/limits";

/**
 * The safety ceiling of the web app's database client (HSA-461). It stops one runaway query, for
 * example a flipped query plan, from holding connections and stalling the app. It is not a speed
 * budget. The import, the seed, migrations, backups and scripts use `createPrismaClient` with no
 * limits.
 *
 * No statement in a save, preview, undo or merge (`SAVE_TRANSACTION_TIMEOUT_MS`) needs more than the
 * statement limit: each statement is one small insert, update or lookup, and a change of 400 edits
 * took about 1.5 seconds in all. So no save sets a longer statement limit. The transaction as a
 * whole may run up to its own limit. `tests/db/database-limits.test.ts` runs the largest save
 * under these limits.
 */
export interface DatabaseLimits {
  /** `DB_STATEMENT_TIMEOUT_MS`: the database cancels any one statement that runs longer. */
  statementTimeoutMs: number;
  /**
   * `DB_IDLE_IN_TRANSACTION_TIMEOUT_MS`: the database ends a session that sits in an open
   * transaction with no statement this long. A save runs its own code between statements, and in a
   * very large delete that work alone passes a minute. So the default is the whole save's limit:
   * this one never ends a save that its own limit still allows.
   */
  idleInTransactionTimeoutMs: number;
  /** `DB_CONNECTION_WAIT_MS`: how long a request waits for a free connection (the pool holds 10). */
  connectionWaitMs: number;
}

export const DEFAULT_DATABASE_LIMITS: DatabaseLimits = {
  statementTimeoutMs: 10_000,
  idleInTransactionTimeoutMs: SAVE_TRANSACTION_TIMEOUT_MS,
  connectionWaitMs: 10_000,
};

function readMs(env: Record<string, string | undefined>, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a whole number of milliseconds above 0, not "${raw}".`);
  return value;
}

/** The limits from the environment, with the defaults. A bad value throws and names the variable. */
export function readDatabaseLimits(env: Record<string, string | undefined>): DatabaseLimits {
  return {
    statementTimeoutMs: readMs(env, "DB_STATEMENT_TIMEOUT_MS", DEFAULT_DATABASE_LIMITS.statementTimeoutMs),
    idleInTransactionTimeoutMs: readMs(env, "DB_IDLE_IN_TRANSACTION_TIMEOUT_MS", DEFAULT_DATABASE_LIMITS.idleInTransactionTimeoutMs),
    connectionWaitMs: readMs(env, "DB_CONNECTION_WAIT_MS", DEFAULT_DATABASE_LIMITS.connectionWaitMs),
  };
}

/**
 * Postgres compiles a query that it expects to be costly before it runs it (JIT). The web app's
 * queries are small: on the server, compiling took 0.4 to 0.8 seconds for queries that run in 13 to
 * 35 ms. So the web app's sessions turn it off.
 */
export const NO_JIT = "-c jit=off";

/**
 * Build a Prisma client for the given connection string (Postgres driver adapter). With no limits
 * it sets none, and leaves JIT as the database has it: scripts, the import and the seed use it so.
 */
export function createPrismaClient(connectionString: string, limits?: DatabaseLimits): PrismaClient {
  const adapter = new PrismaPg(
    limits
      ? {
          connectionString,
          statement_timeout: limits.statementTimeoutMs,
          idle_in_transaction_session_timeout: limits.idleInTransactionTimeoutMs,
          connectionTimeoutMillis: limits.connectionWaitMs,
          options: NO_JIT,
        }
      : { connectionString },
  );
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * The app's shared Prisma client, with the safety limits. One instance per process, reused across
 * hot reloads in dev. Both servers (Next.js and the plain public server) get it here.
 */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    globalForPrisma.prisma = createPrismaClient(url, readDatabaseLimits(process.env));
  }
  return globalForPrisma.prisma;
}
