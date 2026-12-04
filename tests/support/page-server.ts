import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createConnection, createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { join } from "node:path";

/**
 * The production build, served by `next start` for one test file, with a relay in front of the
 * database that records every SQL statement the server runs (HSA-332). A test reads the queries
 * of one page request: the same count the speed check reports for a page's data load, but through
 * the whole Next.js render, so a route that renders twice shows every query twice.
 */
export interface PageServer {
  /** The address of the server, for example `http://127.0.0.1:3201`. */
  origin: string;
  /** Fetch a path, read the whole response, and return its status and the SQL it ran, in order. */
  request(path: string): Promise<{ status: number; queries: string[] }>;
  stop(): Promise<void>;
}

/**
 * A TCP relay to Postgres that reads the client side of the wire protocol. Every query the
 * driver runs sends one Parse message (extended protocol, unnamed statement) or one Query message
 * (simple protocol); the relay keeps the SQL text of each.
 */
async function startQueryRelay(target: URL): Promise<{ port: number; take(): string[]; close(): Promise<void> }> {
  let queries: string[] = [];
  const sockets = new Set<Socket>();
  const server: Server = createServer((client) => {
    const upstream = createConnection({ host: target.hostname, port: Number(target.port || 5432) });
    sockets.add(client).add(upstream);
    let buffer = Buffer.alloc(0);
    let started = false;
    client.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      // The startup message has no type byte: a length, then the protocol version.
      if (!started && buffer.length >= 4) {
        const length = buffer.readInt32BE(0);
        if (buffer.length < length) return void upstream.write(chunk);
        buffer = buffer.subarray(length);
        started = true;
      }
      while (started && buffer.length >= 5) {
        const length = buffer.readInt32BE(1);
        if (buffer.length < length + 1) break;
        const type = String.fromCharCode(buffer[0]);
        const body = buffer.subarray(5, length + 1);
        if (type === "Q") queries.push(body.toString("utf8", 0, body.indexOf(0)));
        if (type === "P") {
          // Parse: the statement name, then the SQL, each ending with a zero byte.
          const sqlStart = body.indexOf(0) + 1;
          queries.push(body.toString("utf8", sqlStart, body.indexOf(0, sqlStart)));
        }
        buffer = buffer.subarray(length + 1);
      }
      upstream.write(chunk);
    });
    upstream.on("data", (chunk) => client.write(chunk));
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
    client.on("error", () => upstream.destroy());
    upstream.on("error", () => client.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    take() {
      const taken = queries;
      queries = [];
      return taken;
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        // `close` waits for open connections: end them.
        for (const socket of sockets) socket.destroy();
      }),
  };
}

/** A free port on 127.0.0.1. */
async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

/** Wait until the server answers its health check. */
async function waitForHealth(origin: string, child: ChildProcess, output: () => string): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`next start stopped (exit ${child.exitCode}):\n${output()}`);
    try {
      if ((await fetch(`${origin}/api/health`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`next start did not answer in 60 s:\n${output()}`);
}

/**
 * Start `next start` on the production build in `.next`, against the test database through the
 * query relay. Run `npm run build` first: the build is what staging and prod serve.
 */
export async function startPageServer(): Promise<PageServer> {
  const root = process.cwd();
  if (!existsSync(join(root, ".next", "BUILD_ID"))) throw new Error("No production build in .next: run `npm run build` before this test");
  const database = new URL(process.env.DATABASE_URL as string);
  const relay = await startQueryRelay(database);
  const relayed = new URL(database);
  relayed.hostname = "127.0.0.1";
  relayed.port = String(relay.port);
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  let output = "";
  const child = spawn(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "--port", String(port)], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: relayed.toString(),
      // Test-only sign-in settings, as in playwright.config.ts. Not secrets.
      AUTH_SECRET: "page-server-only-secret-not-used-anywhere-else",
      AUTH_TRUST_HOST: "true",
      AUTH_URL: origin,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.on("data", (chunk) => (output += chunk));
  child.stderr?.on("data", (chunk) => (output += chunk));
  try {
    await waitForHealth(origin, child, () => output);
  } catch (error) {
    child.kill();
    await relay.close();
    throw error;
  }

  return {
    origin,
    async request(path) {
      relay.take();
      const response = await fetch(`${origin}${path}`, { redirect: "manual" });
      await response.text();
      // A render can still finish work after the last byte (a background prefetch render): wait
      // until no query has arrived for a short while.
      let seen = -1;
      let queries = relay.take();
      while (seen !== queries.length) {
        seen = queries.length;
        await new Promise((resolve) => setTimeout(resolve, 300));
        queries = [...queries, ...relay.take()];
      }
      return { status: response.status, queries };
    },
    async stop() {
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await exited;
      await relay.close();
    },
  };
}
