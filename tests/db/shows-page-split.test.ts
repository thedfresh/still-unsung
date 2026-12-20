import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { EveryShowCards } from "@/components/ui/show/shows-page";
import { listEveryShowCard } from "@/lib/data/public/show-list";
import { getPrisma } from "@/lib/db";
import { renderPage } from "@/public-server/render";
import { inRequest } from "@/public-server/request-context";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";

// The split of one `/shows` request on the plain public server (HSA-622), on the generated
// archive: each query of the page's read with its Postgres time and its rows, then the read with
// the card data built (wall and processor time), then React's HTML (wall and processor time) and
// its size. The staging droplet has one processor for Node and Postgres, so processor time is
// what it multiplies. It prints the tables and checks nothing more. Run it alone, with React's
// production build as the plain server runs it: `npm run measure:shows`.

vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/navigation", () => import("@/public-server/stubs/next-navigation"));
vi.mock("next/headers", () => import("@/public-server/stubs/next-headers"));
vi.mock("@/components/ui/island", () => import("@/public-server/stubs/island"));

const RUNS = 5;
const ISLANDS = { "filtered-cards": ["/_public/islands/filtered-cards.js"] };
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
    const runs: { read: Timing; draw: Timing }[] = [];
    let bytes = 0;
    let cards = 0;
    // One run to warm up, then RUNS runs.
    for (let run = 0; run <= RUNS; run++) {
      const began = performance.now();
      const cpu = process.cpuUsage();
      const list = await listEveryShowCard(db);
      const read = { wall: performance.now() - began, cpu: cpuSince(cpu) };
      const drawn = performance.now();
      const drawCpu = process.cpuUsage();
      const html = await inRequest(new URL("http://localhost/shows"), new Headers(), () => renderPage(createElement(EveryShowCards, { list })), ISLANDS);
      const draw = { wall: performance.now() - drawn, cpu: cpuSince(drawCpu) };
      bytes = html.length;
      cards = list.cards.length;
      if (run > 0) runs.push({ read, draw });
    }
    const queries = await queryTable((client) => listEveryShowCard(client));
    console.table(queries);
    const sum = (key: "planMs" | "runMs") => ms(queries.reduce((total, one) => total + one[key], 0));
    const at = (pick: (run: { read: Timing; draw: Timing }) => number) => ms(median(runs.map(pick)));
    console.table({
      "queries (Postgres)": { wallMs: null, cpuMs: ms(sum("planMs") + sum("runMs")), note: `${queries.length} queries; plan ${sum("planMs")} ms, run ${sum("runMs")} ms` },
      "read and card data (Node)": { wallMs: at((r) => r.read.wall), cpuMs: at((r) => r.read.cpu), note: `${cards} cards` },
      "HTML (React)": { wallMs: at((r) => r.draw.wall), cpuMs: at((r) => r.draw.cpu), note: `${Math.round(bytes / 1024)} kB, ${Math.round(bytes / cards)} bytes a card` },
    });
    expect(cards).toBeGreaterThan(0);
  }, 120_000);
});
