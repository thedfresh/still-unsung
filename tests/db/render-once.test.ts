import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPublicShow } from "@/lib/data/public/show";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getPrisma } from "@/lib/db";
import { largestRecords } from "../support/page-loads";
import { startPageServer, type PageServer } from "../support/page-server";
import { queryCounter } from "../support/query-counter";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";

// One request renders a record page once (HSA-332). The production build serves the generated
// archive through a relay that records the SQL of every query. The record read of the page (the
// shared read that `generateMetadata` and the page share) must run once per request, not once
// per render pass. Before the fix, Partial Prefetching added a second, "runtime prefetch" render
// to every request, and every query of the page ran twice. Run `npm run build` first.

const db = getPrisma();
const counter = queryCounter();
let records: { show: string; work: string };
let server: PageServer;

beforeAll(async () => {
  await resetDatabase(db);
  records = largestRecords(await seedRealisticArchive());
  server = await startPageServer();
}, 240_000);

afterAll(async () => {
  await server?.stop();
  await counter.client.$disconnect();
});

/** How many times each SQL text occurs in a list of queries. */
function tally(queries: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const sql of queries) counts.set(sql, (counts.get(sql) ?? 0) + 1);
  return counts;
}

/**
 * The SQL of the record read, run once outside Next.js, and how often each of its queries runs in
 * one request to the page. A query that runs once in the read runs once in the request.
 */
async function recordReadInRequest(read: () => Promise<unknown>, path: string) {
  counter.reset();
  await read();
  const own = tally(counter.queries());
  const { status, queries } = await server.request(path);
  const inRequest = tally(queries);
  return { status, total: queries.length, own: [...own].map(([sql, times]) => ({ sql: sql.slice(0, 120), times, inRequest: inRequest.get(sql) ?? 0 })) };
}

describe("a record page renders once per request", () => {
  it("the song page runs its record read once", async () => {
    const result = await recordReadInRequest(() => getPublicWorkPage(records.work, counter.client), `/songs/${records.work}`);
    expect(result.status).toBe(200);
    expect(result.own.length).toBeGreaterThan(0);
    for (const query of result.own) expect(query.inRequest, query.sql).toBe(query.times);
  }, 60_000);

  it("the show page runs its record read once", async () => {
    const result = await recordReadInRequest(() => getPublicShow(records.show, counter.client), `/shows/${records.show}`);
    expect(result.status).toBe(200);
    expect(result.own.length).toBeGreaterThan(0);
    for (const query of result.own) expect(query.inRequest, query.sql).toBe(query.times);
  }, 60_000);
});
