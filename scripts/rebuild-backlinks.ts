import { rebuildBacklinks } from "../src/lib/data/backlinks.ts";
import { withDatabase } from "./with-database.ts";

// Usage: npm run db:rebuild-backlinks
// Rescans every note, guide page and page text, and rewrites its backlink rows. Run it once
// after a change to the link types, so older text gets the rows the save would give it today.
// It is safe to run again. It writes only `Backlink` rows, and it writes to the database named
// by DATABASE_URL: check that value before you run it.
await withDatabase(async (db) => {
  const counts = await rebuildBacklinks(db);
  console.log(`Rewrote the backlinks of ${counts.notes} notes, ${counts.guidePages} guide pages and ${counts.pageTexts} page texts.`);
});
