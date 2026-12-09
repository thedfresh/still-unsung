import { createPrismaClient } from "../src/lib/db.ts";
import { markerDate, setMarker } from "../src/lib/data/source-of-truth/marker.ts";

// Usage: npm run db:set-source-of-truth
// Run by hand once, on the day the new database becomes the source of truth. It marks the
// database in DATABASE_URL. The legacy import then refuses to empty it. It refuses to run when
// the marker is already set.
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
const db = createPrismaClient(process.env.DATABASE_URL);
try {
  if (await setMarker(db)) {
    console.log("The database is now marked as the source of truth. The legacy import will refuse it.");
  } else {
    const setAt = await markerDate(db);
    console.error(`The marker is already set (${setAt?.toISOString().slice(0, 10)}). Nothing changed.`);
    process.exitCode = 1;
  }
} finally {
  await db.$disconnect();
}
