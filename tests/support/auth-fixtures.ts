import { randomBytes } from "node:crypto";
import { config } from "dotenv";
import pg from "pg";
import { assertTestDatabase } from "./assert-test-database";

// Browser tests use plain SQL, because Playwright cannot load the generated Prisma client.
config({ path: ".env.test", quiet: true });

/**
 * One pool per database address. A seed makes hundreds of queries; a new connection for each one
 * took seconds of a test's time limit (HSA-542). A database test's address can change between
 * files, so the pool is per address.
 */
const pools = new Map<string, pg.Pool>();

function poolFor(url: string): pg.Pool {
  let pool = pools.get(url);
  if (!pool) {
    // allowExitOnIdle: an idle pool does not keep the test process alive.
    pool = new pg.Pool({ connectionString: url, max: 4, allowExitOnIdle: true });
    // The database tests drop their databases WITH (FORCE) at the end, which closes idle clients.
    // The pool drops a closed client by itself; without a listener the error would stop the process.
    pool.on("error", () => {});
    pools.set(url, pool);
  }
  return pool;
}

export async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  assertTestDatabase(process.env.DATABASE_URL);
  return (await poolFor(process.env.DATABASE_URL!).query<T>(text, values)).rows;
}

/** A unique, obviously fake email, so parallel tests never collide. */
export function uniqueEmail(label: string): string {
  return `${label}-${randomBytes(4).toString("hex")}@example.test`;
}

/** A user the admin "added": the only kind that can sign in. */
export async function seedUser(email: string, role: "ADMIN" | "AGENT"): Promise<string> {
  const id = `test${randomBytes(10).toString("hex")}`;
  await query(`INSERT INTO users (id, email, name, role, "updatedAt") VALUES ($1, $2, 'Test User', $3::"UserRole", now())`, [
    id,
    email,
    role,
  ]);
  return id;
}

/** A user plus a database session for them: the cookie value signs a browser in. */
export async function seedSignedInUser(role: "ADMIN" | "AGENT") {
  const email = uniqueEmail(role.toLowerCase());
  const id = await seedUser(email, role);
  const sessionToken = randomBytes(24).toString("hex");
  await query(`INSERT INTO sessions ("sessionToken", "userId", expires, "updatedAt") VALUES ($1, $2, now() + interval '1 hour', now())`, [
    sessionToken,
    id,
  ]);
  return { id, email, sessionToken };
}

export async function countUsers(email: string): Promise<number> {
  return Number((await query<{ n: string }>("SELECT count(*) AS n FROM users WHERE email = $1", [email]))[0].n);
}

export async function countPasskeys(userId: string): Promise<number> {
  return Number((await query<{ n: string }>('SELECT count(*) AS n FROM authenticators WHERE "userId" = $1', [userId]))[0].n);
}
