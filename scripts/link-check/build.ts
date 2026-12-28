// Build the link check as one file (HSA-657): `npm run build:links`.
//
// It writes `build/link-check/check-links.mjs`, which runs with `node` from a release folder, where
// `scripts/` and `src/` are not packed. Like the plain public server, it holds `scripts/check-links.ts`
// and every module of `src/` it imports; packages stay outside and load from `node_modules/`.
// On the server: `node --env-file=.env build/link-check/check-links.mjs` in the release folder.
import { rm } from "node:fs/promises";
import path from "node:path";
import { build } from "rolldown";
import { isPackage, quietLog } from "../bundle-helpers.ts";

const root = path.resolve(import.meta.dirname, "../..");
const out = path.join(root, "build/link-check");

await rm(out, { recursive: true, force: true });
await build({
  input: path.join(root, "scripts/check-links.ts"),
  platform: "node",
  tsconfig: path.join(root, "tsconfig.json"),
  plugins: [
    {
      name: "link-check",
      resolveId: (id) => (isPackage(id) ? { id, external: true } : null),
    },
  ],
  onLog: quietLog,
  output: { file: path.join(out, "check-links.mjs"), format: "esm" },
});
console.log("Built build/link-check/check-links.mjs.");
