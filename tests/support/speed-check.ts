import { PrismaPg } from "@prisma/adapter-pg";
import { appendFileSync } from "node:fs";
import { PrismaClient } from "@/generated/prisma/client";
import { NO_JIT } from "@/lib/db";

/**
 * The speed check (HSA-289). It times each
 * public page's data load on the generated archive and prints a table.
 *
 * It only reports for now. A later ticket (C9) speeds up the reads that are not counting and sets
 * this to `true`; then a page over a budget fails the test.
 */
export const ENFORCE_SPEED_BUDGETS = false;

/** The budgets of the design. */
export const BUDGETS = { recordQueryMs: 5, passMs: 15, pageMs: 40, pageQueries: 15 };

export interface PageRun {
  queries: number;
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
}

/** A Prisma client that records the database time of every query, with query compiling off as in the web app. */
export function createTimingClient(connectionString: string): { db: PrismaClient; start(): void; stop(): number[] } {
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString, options: NO_JIT }), log: [{ emit: "event", level: "query" }] });
  let durations: number[] | null = null;
  client.$on("query", (event) => {
    durations?.push(event.duration);
  });
  return {
    db: client as unknown as PrismaClient,
    start() {
      durations = [];
    },
    stop() {
      const taken = durations ?? [];
      durations = null;
      return taken;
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
): Promise<PageResult> {
  await load();
  const runs: (PageRun & { wallMs: number })[] = [];
  for (let i = 0; i < 5; i++) {
    timing.start();
    const began = performance.now();
    await load();
    const wallMs = performance.now() - began;
    const durations = timing.stop();
    runs.push({ queries: durations.length, dbMs: durations.reduce((a, b) => a + b, 0), slowestMs: Math.max(0, ...durations), wallMs });
  }
  // A page load with no query means the query log is broken, and every number here is false.
  if (runs.some((run) => run.queries === 0)) throw new Error(`${name}: the page load recorded 0 queries, so the query log is broken`);
  const result = {
    name,
    kind,
    queries: median(runs.map((r) => r.queries)),
    dbMs: median(runs.map((r) => r.dbMs)),
    slowestMs: median(runs.map((r) => r.slowestMs)),
    wallMs: median(runs.map((r) => r.wallMs)),
  };
  const over: string[] = [];
  if (result.queries > BUDGETS.pageQueries) over.push("queries");
  if (result.dbMs > BUDGETS.pageMs) over.push("database time");
  if (result.slowestMs > (kind === "pass" ? BUDGETS.passMs : BUDGETS.recordQueryMs)) over.push("slowest query");
  return { ...result, over };
}

/** The report as a Markdown table. */
export function speedReport(results: PageResult[]): string {
  const rows = results.map(
    (r) => `| ${r.name} | ${r.queries} | ${r.dbMs.toFixed(1)} | ${r.slowestMs.toFixed(1)} | ${r.wallMs.toFixed(1)} | ${r.over.length === 0 ? "within" : `over: ${r.over.join(", ")}`} |`,
  );
  return [
    `Speed check on the generated archive (median of 5 runs; budgets: ${BUDGETS.recordQueryMs} ms a record query, ${BUDGETS.passMs} ms a whole-archive pass, ${BUDGETS.pageMs} ms and ${BUDGETS.pageQueries} queries a page).`,
    `${ENFORCE_SPEED_BUDGETS ? "Enforcing." : "Report only: it does not fail the build."}`,
    "",
    "| Page data load | Queries | Database ms | Slowest query ms | Wall ms | Budget |",
    "|---|---|---|---|---|---|",
    ...rows,
  ].join("\n");
}

/** Print the report, and add it to the GitHub job summary when CI gives one. */
export function publishReport(text: string): void {
  console.log(`\n${text}\n`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `${text}\n`);
}
