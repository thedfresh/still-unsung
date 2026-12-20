// Measure one page on Next.js and on the plain public server, the same way for both (HSA-605,
// HSA-603): `npm run measure:public -- /shows/<slug> [/shows/1978 ...]`.
// Start both first with `npm run compare:public` (Next.js on port 3000, the plain server on 3100).
//
// For each address and server it prints the HTML's bytes as sent with no compression, the same
// bytes after gzip (level 6, as nginx sends them), the script files the page loads with their bytes
// raw and after gzip (HSA-606; every file, the ones they import too, HSA-619; inline scripts are in
// the HTML), the server time (the median time to the last
// byte of 10 requests, after one request to warm up), and the processor time of one request: the
// server's Node processes and the Postgres processes on this machine, over the 10 requests, divided
// by 10. Node time needs the process ids that `compare:public` writes; Postgres time needs Postgres
// on this machine, not in a container. Either reads "n/a" without them. The requests carry no cookie.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { postgresMs, processTimes, treeMs } from "./cpu.ts";
import { allScriptFiles } from "./page-scripts.ts";

const root = path.resolve(import.meta.dirname, "../..");
const PIDS_FILE = path.join(root, "build/public-server/compare-pids.json");
const pids: { next?: number; plain?: number } = existsSync(PIDS_FILE) ? JSON.parse(readFileSync(PIDS_FILE, "utf8")) : {};

const SERVERS = [
  { name: "Next.js", origin: "http://127.0.0.1:3000", pid: pids.next },
  { name: "plain", origin: "http://127.0.0.1:3100", pid: pids.plain },
];
const RUNS = 10;

/** One request: its status, its body and the milliseconds to its last byte. */
async function timed(url: string): Promise<{ status: number; body: Buffer; ms: number }> {
  const start = performance.now();
  const response = await fetch(url, { redirect: "manual", headers: { "Accept-Encoding": "identity" } });
  const body = Buffer.from(await response.arrayBuffer());
  return { status: response.status, body, ms: performance.now() - start };
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** The processor time of the server (its process tree) and of Postgres, now. */
function cpuNow(pid: number | undefined): { node: number | null; postgres: number | null } {
  const all = processTimes();
  return { node: pid === undefined ? null : treeMs(all, pid), postgres: postgresMs(all) };
}

/** Milliseconds per request between two readings, or "n/a". */
const perRequest = (before: number | null, after: number | null) => (before === null || after === null ? "n/a" : `${((after - before) / RUNS).toFixed(1)} ms`);

/**
 * The bytes of every script file a page loads, as sent with no compression and after gzip
 * (HSA-606): the page's own and each file they import (HSA-619), once each.
 */
async function scriptBytes(pageUrl: string, html: string): Promise<{ files: number; raw: number; gzip: number }> {
  const bodies = new Map<string, Buffer>();
  const read = async (url: string) => {
    if (!bodies.has(url)) bodies.set(url, (await timed(url)).body);
    return bodies.get(url)!.toString("utf8");
  };
  const urls = await allScriptFiles(html, pageUrl, read);
  let raw = 0;
  let gzip = 0;
  for (const url of urls) {
    await read(url);
    const body = bodies.get(url)!;
    raw += body.length;
    gzip += gzipSync(body, { level: 6 }).length;
  }
  return { files: urls.length, raw, gzip };
}

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error("Give one or more addresses: npm run measure:public -- /shows/<slug>");
  process.exit(1);
}

console.log(`| address | server | status | HTML bytes | gzip bytes | script files | script bytes | script gzip bytes | server time (median of ${RUNS}) | Node processor time per request | Postgres processor time per request |`);
console.log("|---|---|---|---|---|---|---|---|---|---|---|");
for (const path of paths) {
  for (const server of SERVERS) {
    const url = `${server.origin}${path}`;
    await timed(url);
    const runs = [];
    const before = cpuNow(server.pid);
    for (let i = 0; i < RUNS; i += 1) runs.push(await timed(url));
    const after = cpuNow(server.pid);
    const last = runs.at(-1)!;
    const gzip = gzipSync(last.body, { level: 6 }).length;
    const time = median(runs.map((run) => run.ms)).toFixed(1);
    const js = await scriptBytes(url, last.body.toString("utf8"));
    console.log(`| ${path} | ${server.name} | ${last.status} | ${last.body.length} | ${gzip} | ${js.files} | ${js.raw} | ${js.gzip} | ${time} ms | ${perRequest(before.node, after.node)} | ${perRequest(before.postgres, after.postgres)} |`);
  }
}
