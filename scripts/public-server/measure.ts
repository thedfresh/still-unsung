// Measure one page on Next.js and on the plain public server, the same way for both (HSA-605):
// `npm run measure:public -- /shows/<slug> [/shows/<slug>?view=verbose ...]`.
// Start both first with `npm run compare:public` (Next.js on port 3000, the plain server on 3100).
//
// For each address and server it prints the HTML's bytes as sent with no compression, the same
// bytes after gzip (level 6, as nginx sends them), and the server time: the median time to the
// last byte of 10 requests, after one request to warm up. The requests carry no cookie.
import { gzipSync } from "node:zlib";

const SERVERS = [
  { name: "Next.js", origin: "http://127.0.0.1:3000" },
  { name: "plain", origin: "http://127.0.0.1:3100" },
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

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error("Give one or more addresses: npm run measure:public -- /shows/<slug>");
  process.exit(1);
}

console.log("| address | server | status | HTML bytes | gzip bytes | server time (median of 10) |");
console.log("|---|---|---|---|---|---|");
for (const path of paths) {
  for (const server of SERVERS) {
    const url = `${server.origin}${path}`;
    await timed(url);
    const runs = [];
    for (let i = 0; i < RUNS; i += 1) runs.push(await timed(url));
    const last = runs.at(-1)!;
    const gzip = gzipSync(last.body, { level: 6 }).length;
    console.log(`| ${path} | ${server.name} | ${last.status} | ${last.body.length} | ${gzip} | ${median(runs.map((run) => run.ms)).toFixed(1)} ms |`);
  }
}
