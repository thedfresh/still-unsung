// Run the plain public server beside `next start` on your machine, to compare the two:
// `npm run compare:public`. Build both first: `npm run build` and `npm run build:public`.
//
// - Next.js alone: http://localhost:3000
// - The plain server, which hands Next.js every request it does not serve: http://localhost:3100
//
// Both read `.env`. Ctrl-C stops both.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const NEXT_PORT = "3000";
const PLAIN_PORT = "3100";

for (const [file, command] of [
  [".next/BUILD_ID", "npm run build"],
  ["build/public-server/server.mjs", "npm run build:public"],
]) {
  if (!existsSync(path.join(root, file))) {
    console.error(`Missing ${file}: run \`${command}\` first.`);
    process.exit(1);
  }
}
const envFile = existsSync(path.join(root, ".env")) ? ["--env-file=.env"] : [];

const children: ChildProcess[] = [
  spawn(process.execPath, [...envFile, "node_modules/next/dist/bin/next", "start", "-p", NEXT_PORT], { cwd: root, stdio: "inherit" }),
  spawn(process.execPath, [...envFile, "build/public-server/server.mjs"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "production", PORT: PLAIN_PORT, PUBLIC_SERVER_NEXT_URL: `http://127.0.0.1:${NEXT_PORT}` },
  }),
];
console.log(`Next.js: http://localhost:${NEXT_PORT}   plain server: http://localhost:${PLAIN_PORT}   (Ctrl-C stops both)`);

/** Stop both servers; when one stops by itself, stop the other too. */
function stopAll(code: number): void {
  for (const child of children) if (child.exitCode === null) child.kill("SIGTERM");
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => stopAll(code ?? 0));
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
