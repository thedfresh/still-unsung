import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * A Prisma client that counts the queries it runs, for a test that says "one query" or "no
 * query". `reset()` sets the count to zero; `count()` reads it. Call `client.$disconnect()` after.
 */
export function queryCounter(): { client: PrismaClient; reset: () => void; count: () => number } {
  let queries = 0;
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
    log: [{ emit: "event", level: "query" }],
  });
  client.$on("query", () => {
    queries += 1;
  });
  return { client, reset: () => (queries = 0), count: () => queries };
}
