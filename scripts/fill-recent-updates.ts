import type { Tx } from "../src/lib/data/changes/rows.ts";
import { fillRecentUpdates } from "../src/lib/data/updates/fill.ts";
import { withDatabase } from "./with-database.ts";

// Usage: npm run db:fill-recent-updates
// On the server, in the release folder: node --env-file=.env build/recent-updates/fill-recent-updates.mjs
// Fills in the rows of the updates page (HSA-652) for the changes saved before the
// `recent_updates` table existed. A save stores its own rows; this is only for older changes.
// It is safe to run again: a change that has rows is left as it is. It writes only
// `RecentUpdate` rows, to the database named by DATABASE_URL: check that value before you run it.
await withDatabase(async (db) => {
  const counts = await fillRecentUpdates(db as unknown as Tx);
  console.log(`Read ${counts.changes} older changes and stored ${counts.rows} rows.`);
});
