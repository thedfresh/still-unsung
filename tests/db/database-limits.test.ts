// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainAlone, type PlainAlone } from "../support/plain-servers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SAVE_TRANSACTION_TIMEOUT_MS } from "@/lib/data/changes/limits";
import { createPrismaClient, DEFAULT_DATABASE_LIMITS, getPrisma, readDatabaseLimits } from "@/lib/db";
import { seedShowList } from "../support/public-show-list-seed";
import { resetDatabase } from "../support/reset-database";

// The safety ceiling of the web app's database client (HSA-461). The saves under these limits are
// in `agent-self-apply.test.ts` (400 edits, through `getPrisma`).

const url = process.env.DATABASE_URL as string;
const SHORT = { statementTimeoutMs: 300, idleInTransactionTimeoutMs: 60_000, connectionWaitMs: 10_000 };
const clients: ReturnType<typeof createPrismaClient>[] = [];
const client = (limits?: typeof SHORT) => {
  const made = createPrismaClient(url, limits);
  clients.push(made);
  return made;
};

afterAll(async () => {
  await Promise.all(clients.map((made) => made.$disconnect()));
});

describe("the limits of the web app's client", () => {
  it("has the defaults, and the environment overrides them", () => {
    expect(readDatabaseLimits({})).toEqual(DEFAULT_DATABASE_LIMITS);
    expect(DEFAULT_DATABASE_LIMITS.statementTimeoutMs).toBe(10_000);
    // The idle limit never ends a save that its own limit still allows.
    expect(DEFAULT_DATABASE_LIMITS.idleInTransactionTimeoutMs).toBeGreaterThanOrEqual(SAVE_TRANSACTION_TIMEOUT_MS);
    expect(readDatabaseLimits({ DB_STATEMENT_TIMEOUT_MS: "2500", DB_CONNECTION_WAIT_MS: "" })).toEqual({
      ...DEFAULT_DATABASE_LIMITS,
      statementTimeoutMs: 2500,
    });
    expect(() => readDatabaseLimits({ DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: "soon" })).toThrow(/DB_IDLE_IN_TRANSACTION_TIMEOUT_MS/);
  });

  it("sets the limits on the shared client's sessions", async () => {
    const [row] = await getPrisma().$queryRaw<{ s: string; i: string }[]>`
      select current_setting('statement_timeout') as s, current_setting('idle_in_transaction_session_timeout') as i`;
    expect(row).toEqual({ s: "10s", i: "2min" });
  });

  it("turns query compiling (JIT) off on the shared client's sessions", async () => {
    const [row] = await getPrisma().$queryRaw<{ jit: string }[]>`select current_setting('jit') as jit`;
    expect(row.jit).toBe("off");
  });

  it("cancels a statement that runs over the limit", async () => {
    const started = Date.now();
    await expect(client(SHORT).$queryRaw`select pg_sleep(5)::text`).rejects.toThrow(/statement timeout/);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("does not limit the client that scripts, the import and the seed use", async () => {
    const [row] = await client().$queryRaw<{ s: string }[]>`select current_setting('statement_timeout') as s`;
    expect(row.s).toBe("0");
    await expect(client().$queryRaw`select pg_sleep(0.6)::text`).resolves.toBeDefined();
  });
});

describe("a public page whose query is cancelled", () => {
  let plain: PlainAlone;
  const globals = globalThis as unknown as { prisma?: unknown };
  let saved: unknown;

  beforeAll(async () => {
    await resetDatabase(getPrisma());
    await seedShowList({ year: 1981 });
    plain = await startPlainAlone();
  }, 60_000);

  afterAll(async () => {
    globals.prisma = saved;
    await plain?.stop();
    await resetDatabase(getPrisma());
  });

  it("answers with the plain error page, not a hang", async () => {
    saved = globals.prisma;
    globals.prisma = client(SHORT); // the pages read through `getPrisma`
    const locker = client();
    let status = 0;
    let html = "";
    const started = Date.now();
    // Another session holds the table: the page's read waits, and the limit cancels it.
    await locker.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`lock table shows, entities in access exclusive mode`);
      const response = await fetch(`${plain.origin}/shows/1981`, { redirect: "manual" });
      status = response.status;
      html = await response.text();
    });
    expect(Date.now() - started).toBeLessThan(5000);
    expect(status).toBe(500);
    expect(html).toContain("Something went wrong");
    expect(html).not.toContain("statement timeout");
  });
});
