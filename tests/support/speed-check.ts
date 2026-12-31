import { PrismaPg } from "@prisma/adapter-pg";
import type { EventEmitter } from "node:events";
import { appendFileSync } from "node:fs";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";
import { NO_JIT } from "@/lib/db";

/**
 * The speed check (HSA-289). It times each
 * public page's data load on the generated archive and prints a table.
 *
 * It reports the budgets for now. A later ticket (C9) speeds up the reads that are not counting and
 * sets this to `true`; then a page over a budget fails the test. A page with a `limit` (`page-loads.ts`)
 * fails the test already: it counts queries and rows, which are the same on every computer.
 */
export const ENFORCE_SPEED_BUDGETS = false;

/** The budgets of the design. */
export const BUDGETS = { recordQueryMs: 5, passMs: 15, pageMs: 40, pageQueries: 15 };

/**
 * The most a page's data load may ask of the database. A page has a limit once its reads are cut to
 * what it shows. `rows` are the rows the database sends: it does not see the rows a query reads and
 * leaves out, or a relation joined into its parent's row (`JOIN`). The load runs outside a request,
 * so a read that a request shares can count twice: the numbers are a tripwire, not the page's own.
 */
export interface PageLimit {
  queries: number;
  rows: number;
}

export interface PageRun {
  queries: number;
  /** The rows the database sent, over every query. */
  rows: number;
  /** The sum of the database time of every query, in ms. */
  dbMs: number;
  slowestMs: number;
}

export interface PageResult extends PageRun {
  name: string;
  /** "pass" for a page that reads whole-archive lists, "record" for the page of one record. */
  kind: "pass" | "record";
  wallMs: number;
  over: string[];
  /** What passes the page's own limit; it fails the test. */
  broken: string[];
  limit?: PageLimit;
}

/** What the timing client saw: the database time of each query, and the rows of all of them. */
interface Reads {
  durations: number[];
  rows: number;
}

/** A Prisma client that records the database time and the rows of every query, with query compiling off as in the web app. */
export function createTimingClient(connectionString: string): { db: PrismaClient; start(): void; stop(): Reads } {
  let rows = 0;
  const pool = new Pool({ connectionString, options: NO_JIT });
  // Each row is a message on the connection, whichever way the query was sent. `pg` does not type `connection`.
  pool.on("connect", (one) => {
    (one as unknown as { connection: EventEmitter }).connection.on("dataRow", () => rows++);
  });
  const client = new PrismaClient({ adapter: new PrismaPg(pool, { disposeExternalPool: true }), log: [{ emit: "event", level: "query" }] });
  let durations: number[] | null = null;
  client.$on("query", (event) => {
    durations?.push(event.duration);
  });
  return {
    db: client as unknown as PrismaClient,
    start() {
      durations = [];
      rows = 0;
    },
    stop() {
      const taken = durations ?? [];
      durations = null;
      return { durations: taken, rows };
    },
  };
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Run a page's data load once to warm up, then 5 times; report the median of each measure. */
export async function measurePage(
  timing: ReturnType<typeof createTimingClient>,
  name: string,
  kind: PageResult["kind"],
  load: () => Promise<unknown>,
  limit?: PageLimit,
): Promise<PageResult> {
  await load();
  const runs: (PageRun & { wallMs: number })[] = [];
  for (let i = 0; i < 5; i++) {
    timing.start();
    const began = performance.now();
    await load();
    const wallMs = performance.now() - began;
    const { durations, rows } = timing.stop();
    runs.push({ queries: durations.length, rows, dbMs: durations.reduce((a, b) => a + b, 0), slowestMs: Math.max(0, ...durations), wallMs });
  }
  // A page load with no query means the query log is broken, and every number here is false.
  if (runs.some((run) => run.queries === 0)) throw new Error(`${name}: the page load recorded 0 queries, so the query log is broken`);
  // A page always reads a row, so no row means the count is broken, and a limit on it would never fail.
  if (limit && runs.some((run) => run.rows === 0)) throw new Error(`${name}: the page load recorded 0 rows, so the row count is broken`);
  const result = {
    name,
    kind,
    queries: median(runs.map((r) => r.queries)),
    rows: median(runs.map((r) => r.rows)),
    dbMs: median(runs.map((r) => r.dbMs)),
    slowestMs: median(runs.map((r) => r.slowestMs)),
    wallMs: median(runs.map((r) => r.wallMs)),
  };
  const over: string[] = [];
  if (result.queries > BUDGETS.pageQueries) over.push("queries");
  if (result.dbMs > BUDGETS.pageMs) over.push("database time");
  if (result.slowestMs > (kind === "pass" ? BUDGETS.passMs : BUDGETS.recordQueryMs)) over.push("slowest query");
  const broken: string[] = [];
  if (limit && result.queries > limit.queries) broken.push(`${result.queries} queries, limit ${limit.queries}`);
  if (limit && result.rows > limit.rows) broken.push(`${result.rows} rows, limit ${limit.rows}`);
  return { ...result, over, broken, limit };
}

/** The report as a Markdown table. */
export function speedReport(results: PageResult[]): string {
  const rows = results.map(
    (r) => `| ${r.name} | ${r.queries}${r.limit ? ` (limit ${r.limit.queries})` : ""} | ${r.rows}${r.limit ? ` (limit ${r.limit.rows})` : ""} | ${r.dbMs.toFixed(1)} | ${r.slowestMs.toFixed(1)} | ${r.wallMs.toFixed(1)} | ${r.over.length === 0 ? "within" : `over: ${r.over.join(", ")}`} |`,
  );
  return [
    `Speed check on the generated archive (median of 5 runs; budgets: ${BUDGETS.recordQueryMs} ms a record query, ${BUDGETS.passMs} ms a whole-archive pass, ${BUDGETS.pageMs} ms and ${BUDGETS.pageQueries} queries a page).`,
    `${ENFORCE_SPEED_BUDGETS ? "Enforcing the budgets." : "The budgets are a report only. A page with a limit fails the build when it passes it."}`,
    "",
    "| Page data load | Queries | Rows | Database ms | Slowest query ms | Wall ms | Budget |",
    "|---|---|---|---|---|---|---|",
    ...rows,
  ].join("\n");
}

/** Print the report, and add it to the GitHub job summary when CI gives one. */
export function publishReport(text: string): void {
  console.log(`\n${text}\n`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `${text}\n`);
}
