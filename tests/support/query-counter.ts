import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * A Prisma client that counts the queries it runs, for a test that says "one query" or "no
 * query". `reset()` sets the count to zero; `count()` reads it; `queries()` gives the SQL of each
 * query since the reset, in order. Call `client.$disconnect()` after.
 */
export function queryCounter(): { client: PrismaClient; reset: () => void; count: () => number; queries: () => string[] } {
  let queries: string[] = [];
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL as string }),
    log: [{ emit: "event", level: "query" }],
  });
  client.$on("query", (event) => {
    queries.push(event.query);
  });
  return { client, reset: () => (queries = []), count: () => queries.length, queries: () => [...queries] };
}
