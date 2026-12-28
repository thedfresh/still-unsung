// Build the jobs that run on the server, each as one file: `npm run build:jobs`.
//
// A release folder holds no `scripts/` and no `src/`, so a job is packed as one file that runs with
// `node`. Like the plain public server, each file holds its script and every module of `src/` it
// imports; packages stay outside and load from `node_modules/`. On the server, in the release folder:
//   node --env-file=.env build/link-check/check-links.mjs                      the link check (HSA-657)
//   node --env-file=.env build/recent-updates/fill-recent-updates.mjs          older changes on the updates page (HSA-652)
import { rm } from "node:fs/promises";
import path from "node:path";
import { build } from "rolldown";
import { isPackage, quietLog } from "./bundle-helpers.ts";

const JOBS = [
  { script: "scripts/check-links.ts", file: "build/link-check/check-links.mjs" },
  { script: "scripts/fill-recent-updates.ts", file: "build/recent-updates/fill-recent-updates.mjs" },
];

const root = path.resolve(import.meta.dirname, "..");

for (const job of JOBS) {
  const file = path.join(root, job.file);
  await rm(path.dirname(file), { recursive: true, force: true });
  await build({
    input: path.join(root, job.script),
    platform: "node",
    tsconfig: path.join(root, "tsconfig.json"),
    plugins: [
      {
        name: "server-job",
        resolveId: (id) => (isPackage(id) ? { id, external: true } : null),
      },
    ],
    onLog: quietLog,
    output: { file, format: "esm" },
  });
  console.log(`Built ${job.file}.`);
}
