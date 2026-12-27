import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";

/**
 * Run a one-off job on the database named by DATABASE_URL, then disconnect. The data scripts
 * (`db:rebuild-backlinks`, `db:fill-recent-updates`) call it: check that value before you run one.
 */
export async function withDatabase(run: (db: PrismaClient) => Promise<void>): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await run(db);
  } finally {
    await db.$disconnect();
  }
}
