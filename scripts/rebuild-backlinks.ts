import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { rebuildBacklinks } from "../src/lib/data/backlinks.ts";

// Usage: npm run db:rebuild-backlinks
// Rescans every note, guide page and page text, and rewrites its backlink rows. Run it once
// after a change to the link types, so older text gets the rows the save would give it today.
// It is safe to run again. It writes only `Backlink` rows, and it writes to the database named
// by DATABASE_URL: check that value before you run it.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  const counts = await rebuildBacklinks(db);
  console.log(`Rewrote the backlinks of ${counts.notes} notes, ${counts.guidePages} guide pages and ${counts.pageTexts} page texts.`);
} finally {
  await db.$disconnect();
}
