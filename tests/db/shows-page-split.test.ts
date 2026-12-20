// First: it mocks the Next-only imports with the plain server's stand-ins.
import { plainShowsHtml } from "../support/plain-shows-html";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { buildTimelineCards, readCardRows } from "@/lib/data/cards/read";
import { listEveryShowCard } from "@/lib/data/public/show-list";
import { getPrisma } from "@/lib/db";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";

// The split of one `/shows` request on the plain public server (HSA-622), on the generated
// archive: each query of the page's read with its Postgres time and its rows, then the read with
// the card data built (wall and processor time), and its parts one at a time:
// the card rows (the queries and their unpacking) and the card building (HSA-630); then React's
// HTML (wall and processor time) and its size, at `/shows` and at its busiest year's date
// address (HSA-631), which sends the same list with that year's style. The staging droplet has one processor for Node and
// Postgres, so processor time is what it multiplies. It prints the tables and checks nothing more.
// Run it alone, with React's production build as the plain server runs it: `npm run measure:shows`.

const RUNS = 5;
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const ms = (value: number) => Math.round(value * 10) / 10;

/** One part of a request: its wall time and this process's processor time, in ms. */
interface Timing {
  wall: number;
  cpu: number;
}

/** Processor time of this process since `since`, in ms: Node's own work, not the time it waits for Postgres. */
function cpuSince(since: NodeJS.CpuUsage): number {
  const used = process.cpuUsage(since);
  return (used.user + used.system) / 1000;
}

/** Each query of one read, with Postgres's own time (`EXPLAIN ANALYZE`, no per-step timing) and the rows it gives. */
async function queryTable(read: (db: PrismaClient) => Promise<unknown>) {
  const logged: { query: string; params: string }[] = [];
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }), log: [{ emit: "event", level: "query" }] });
  db.$on("query", (event) => logged.push({ query: event.query, params: event.params }));
  try {
    await read(db);
    const out = [];
    for (const { query, params } of logged.filter((one) => /^\s*(SELECT|WITH)/i.test(one.query))) {
      const plan = await db.$queryRawUnsafe<{ "QUERY PLAN": string }[]>(`EXPLAIN (ANALYZE, TIMING OFF) ${query}`, ...(JSON.parse(params) as unknown[]));
      const text = plan.map((row) => row["QUERY PLAN"]).join("\n");      out.push({
        query: query.replace(/\s+/g, " ").trim().slice(0, 70),
        rows: Number(text.match(/actual rows=([\d.]+)/)?.[1]),
        planMs: Number(text.match(/Planning Time: ([\d.]+)/)?.[1]),
        runMs: Number(text.match(/Execution Time: ([\d.]+)/)?.[1]),
      });
    }
    return out;
  } finally {
    await db.$disconnect();
  }
}

describe.runIf(process.env.MEASURE_SHOWS === "1")("the split of one /shows request on the generated archive", () => {
  const db = getPrisma();

  beforeAll(async () => {
    await resetDatabase(db);
    await seedRealisticArchive();
  }, 180_000);

  afterAll(() => resetDatabase(db));

  it("prints the queries, the read and the HTML", async () => {
    type Run = Record<"read" | "draw" | "year", Timing>;
    type Parts = Record<"rows" | "build", Timing>;
    const runs: Run[] = [];
    const parts: Parts[] = [];
    let bytes = 0;
    let cards = 0;
    /** The wall and processor time of one step. */
    const timed = async <T,>(step: () => Promise<T> | T): Promise<[T, Timing]> => {
      const began = performance.now();
      const cpu = process.cpuUsage();
      const out = await step();
      return [out, { wall: performance.now() - began, cpu: cpuSince(cpu) }];
    };
    // One run to warm up, then RUNS runs.
    let ids: number[] = [];
    // A date address (HSA-631) is the same list with its year's style: the year with the most shows.
    let busiest = 0;
    let yearBytes = { raw: 0, gzip: 0 };
    let gzipBytes = 0;
    for (let run = 0; run <= RUNS; run++) {
      const [list, read] = await timed(() => listEveryShowCard(db));
      const [html, draw] = await timed(() => plainShowsHtml(list));
      const years = Map.groupBy(list.flags.filter((one) => one.year !== null), (one) => one.year!);
      busiest = [...years].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? 0;
      const [yearHtml, year] = await timed(() => plainShowsHtml(list, `/shows/${busiest}`));
      bytes = html.length;
      gzipBytes = gzipSync(html).length;
      yearBytes = { raw: yearHtml.length, gzip: gzipSync(yearHtml).length };
      cards = list.cards.length;
      ids = list.cards.map((card) => card.id);
      if (run > 0) runs.push({ read, draw, year });
    }
    // Then the parts of the read, one at a time (HSA-630), after the request's own runs, so those
    // stay as they were measured before. (The filter facts' own reader went with the home page's pills,
    // HSA-625; they stay inside the read above.)
    for (let run = 0; run < RUNS; run++) {
      const [rows, rowsTime] = await timed(() => readCardRows(ids, db));
      const [, build] = await timed(() => buildTimelineCards(ids, rows));
      parts.push({ rows: rowsTime, build });
    }
    const queries = await queryTable((client) => listEveryShowCard(client));
    console.table(queries);
    const sum = (key: "planMs" | "runMs") => ms(queries.reduce((total, one) => total + one[key], 0));
    const at = (list: Timing[]) => ({ wallMs: ms(median(list.map((one) => one.wall))), cpuMs: ms(median(list.map((one) => one.cpu))) });
    console.table({
      "queries (Postgres)": { wallMs: null, cpuMs: ms(sum("planMs") + sum("runMs")), note: `${queries.length} queries; plan ${sum("planMs")} ms, run ${sum("runMs")} ms` },
      "read and card data (Node)": { ...at(runs.map((r) => r.read)), note: `${cards} cards, with the filter facts; the parts below are the cards' own` },
      "  card rows (queries and unpack)": { ...at(parts.map((p) => p.rows)), note: "readCardRows" },
      "  card building": { ...at(parts.map((p) => p.build)), note: "buildTimelineCards" },
      "HTML (React)": { ...at(runs.map((r) => r.draw)), note: `${Math.round(bytes / 1024)} kB (${Math.round(gzipBytes / 1024)} kB gzip), ${Math.round(bytes / cards)} bytes a card` },
      [`HTML at /shows/${busiest} (HSA-631)`]: { ...at(runs.map((r) => r.year)), note: `${Math.round(yearBytes.raw / 1024)} kB (${Math.round(yearBytes.gzip / 1024)} kB gzip): every card, the others hidden` },
    });
    expect(cards).toBeGreaterThan(0);
  }, 120_000);
});
