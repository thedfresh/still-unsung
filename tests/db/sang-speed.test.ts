import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sangAt } from "@/lib/data/membership";
import { getPrisma } from "@/lib/db";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { query } from "../support/auth-fixtures";
import { seedRealisticArchive, type RealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";
import { createTimingClient, publishReport } from "../support/speed-check";

// The "Sang" list of the largest person (HSA-620): an invented Hunter on the generated archive
// (850 shows, about 10,000 segments), with invented vocal entries, default singers and guests.
// The read before HSA-620 took about 320 ms here; the flat reads take about a fifth of that.

const db = getPrisma();
const timing = createTimingClient(process.env.DATABASE_URL!);
let archive: RealisticArchive;
let hunter: { id: number; key: string };

/** Make one entity row per value and insert one row each into `table`, in one statement. */
async function bulkRows(kind: string, table: string, columns: string, values: string, arrays: unknown[]): Promise<void> {
  await query(
    `WITH e AS (INSERT INTO entities (kind, "isPublic") SELECT '${kind}', true FROM unnest($1::int[]) RETURNING id),
       n AS (SELECT id, row_number() OVER (ORDER BY id) r FROM e),
       s AS (SELECT v, row_number() OVER () r FROM unnest($1::int[]) v)
     INSERT INTO ${table} (id, ${columns}, "updatedAt") SELECT n.id, ${values}, now() FROM n JOIN s USING (r)`,
    arrays,
  );
}

beforeAll(async () => {
  await resetDatabase(db);
  archive = await seedRealisticArchive();
  const [{ id }] = await query<{ id: number }>(`INSERT INTO entities (kind, "isPublic") VALUES ('PERSON', true) RETURNING id`);
  await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, 'Invented Hunter', $2, 'invented-hunter', now())`, [id, HUNTER_KEY]);
  hunter = { id, key: HUNTER_KEY };
  const people = archive.ids.people;
  // Hunter is a member of the six Hunter bands, and four guests play at every show.
  await bulkRows("LINEUP_ENTRY", "lineup_entries", `"bandId", "personId"`, `s.v, ${id}`, [archive.ids.bands.slice(0, 6)]);
  await bulkRows("LINEUP_ENTRY", "lineup_entries", `"showId", "personId"`, `s.v, ($2::int[])[(s.r % 200) + 1]`, [archive.ids.shows.flatMap((show) => [show, show, show, show]), people]);
  // Every 8th segment names a lead singer and every 20th a harmony; every 10th work has a default singer.
  await bulkRows("VOCAL_ENTRY", "vocal_entries", `"segmentId", "personId", role`, `s.v, ($2::int[])[(s.r % 40) + 1], 'LEAD'`, [archive.ids.segments.filter((_, i) => i % 8 === 0), people]);
  await bulkRows("VOCAL_ENTRY", "vocal_entries", `"segmentId", "personId", role`, `s.v, ($2::int[])[(s.r % 40) + 1], 'HARMONY'`, [archive.ids.segments.filter((_, i) => i % 20 === 3), people]);
  await bulkRows("WORK_SINGER", "work_singers", `"workId", "personId"`, `s.v, ($2::int[])[(s.r % 40) + 1]`, [archive.ids.works.filter((_, i) => i % 10 === 0), people]);
  await query("ANALYZE");
}, 180_000);

afterAll(async () => {
  await timing.db.$disconnect();
});

describe("the Sang list of the largest person", () => {
  it("reads in a fixed number of flat queries, whatever the number of segments, and reports its time", async () => {
    // Warm up: the first calls pay for Node's and Postgres's first runs.
    for (let i = 0; i < 5; i++) await sangAt(timing.db, hunter);
    const runs: { ms: number; queries: number[] }[] = [];
    for (let i = 0; i < 7; i++) {
      timing.start();
      const began = performance.now();
      const rows = await sangAt(timing.db, hunter);
      runs.push({ ms: performance.now() - began, queries: timing.stop().durations });
      expect(rows.length).toBeGreaterThan(300);
    }
    const median = runs.map((run) => run.ms).sort((a, b) => a - b)[3];
    const slowest = Math.max(...runs.flatMap((run) => run.queries));
    publishReport(`Sang list of the largest invented person (HSA-620): median ${median.toFixed(1)} ms, ${runs[0].queries.length} queries, slowest query ${slowest.toFixed(1)} ms.`);
    // Seven flat queries: the default singers, their lineup entries, the segments, the vocal
    // entries, the sets with their shows, the bands and the works. The time is reported, not
    // tested: other test files load the same database at the same time (as the speed check does).
    expect(runs.every((run) => run.queries.length === 7)).toBe(true);
  }, 120_000);
});
