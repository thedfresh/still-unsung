import { createPrismaClient } from "../src/lib/db.ts";
import { reslugRecords } from "../src/lib/data/addresses/reslug.ts";

// Usage: npm run db:reslug            (dry run: lists every change, writes nothing)
//        npm run db:reslug -- --apply (writes them)
// Run it once after the slug rule changed (item 175, HSA-479; item 188, HSA-499): punctuation is
// removed, and works that share a title follow item 188. A shared-title work whose new slug is
// taken keeps its slug and is listed as a tie: type its slug in the admin. Every record whose stored slug differs from the rule gets
// the new slug, and its old address forwards to it with one 301. The script lists every change.
// It writes to the database named by DATABASE_URL: check that value, and run staging first.
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const apply = process.argv.includes("--apply");

/** Thrown to roll the dry run back after the changes are listed. */
class DryRun extends Error {}

const db = createPrismaClient(url);
try {
  let count = 0;
  try {
    await db.$transaction(
      async (tx) => {
        const ties: Awaited<ReturnType<typeof reslugRecords>> = [];
        const changes = await reslugRecords(tx, undefined, ties);
        for (const change of changes) console.log(`${change.kind} ${change.id}: ${change.from ?? "(none)"} -> ${change.to ?? "(none)"}`);
        for (const tie of ties) console.log(`Tie, not changed: ${tie.kind} ${tie.id} keeps ${tie.from ?? "(none)"}; "${tie.to}" is taken. Type its slug in the admin.`);
        count = changes.length;
        if (!apply) throw new DryRun();
      },
      { timeout: 600_000, maxWait: 60_000 },
    );
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
  }
  console.log(apply ? `Changed ${count} slugs. Each old address forwards to the new one.` : `Dry run: ${count} slugs would change. Nothing was written. Run again with --apply.`);
} finally {
  await db.$disconnect();
}
