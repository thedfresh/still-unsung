import { readdirSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, vi } from "vitest";
import { assetTable } from "@/public-server/assets";
import { PAGES } from "@/public-server/pages";
import { createPublicServer } from "@/public-server/server";
import { mainNavItems } from "@/lib/data/menu";
import { getPrisma } from "@/lib/db";
import { startPageServer, type PageServer } from "./page-server";
import { addTimelineFacts, seedShowList, type ShowListFixture, type TimelineFacts } from "./public-show-list-seed";
import { resetDatabase } from "./reset-database";

// The bundle resolves these to the stand-ins (scripts/public-server/build.ts); so does a test that
// imports this module. Vitest lifts these calls above the imports.
vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/image", () => import("@/public-server/stubs/next-image"));
vi.mock("next/navigation", () => import("@/public-server/stubs/next-navigation"));
vi.mock("next/headers", () => import("@/public-server/stubs/next-headers"));
vi.mock("next/server", () => import("@/public-server/stubs/next-server"));
vi.mock("@/components/ui/island", () => import("@/public-server/stubs/island"));

/** The island bundles' addresses in the test servers (no file is behind them). */
export const PLAIN_ISLANDS: Record<string, string> = Object.fromEntries(
  // One entry file per kind: `ISLAND_KINDS` is not importable here, as the island module is mocked.
  readdirSync("src/public-server/browser/islands").map((file) => {
    const kind = file.replace(/\.tsx$/, "");
    return [kind, `/_public/islands/${kind}.test.js`];
  }),
);

/** The chunk every island bundle imports in the test servers (HSA-619): a page lists it once as a module preload. */
export const PLAIN_SHARED_CHUNK = "/_public/islands/shared.test.js";

/** The loading bar's script in the test servers (HSA-619): every page loads it. */
export const PLAIN_LOADING_BAR = "/_public/islands/loading-bar.test.js";

/** The test servers' manifest: each kind's files (its own, then the shared chunk) and the loading bar. */
export const PLAIN_MANIFEST = {
  stylesheet: "/_public/styles.test.css",
  islands: Object.fromEntries(Object.entries(PLAIN_ISLANDS).map(([kind, file]) => [kind, [file, PLAIN_SHARED_CHUNK]])),
  loadingBar: PLAIN_LOADING_BAR,
  images: {},
  files: [],
};

/**
 * The servers of a plain public server test (HSA-605, HSA-603): Next.js (the production build), the
 * plain server in front of it, and the plain server in front of a stand-in Next.js that records
 * what reaches it. Import this module before any app module.
 */
export interface PlainServers {
  next: PageServer;
  /** The plain server in front of the real Next.js. */
  plainOrigin: string;
  /** The HTML of a path from one server; it must answer 200. */
  html(origin: string, path: string): Promise<string>;
  /**
   * True when the plain server answered the path itself; false when the request reached the
   * stand-in Next.js, unchanged.
   */
  answeredByPlain(path: string, headers?: Record<string, string>): Promise<boolean>;
  /** The last request that reached the stand-in. */
  lastForwarded(): { url: string; headers: http.IncomingHttpHeaders } | undefined;
  stop(): Promise<void>;
}

const listen = async (server: http.Server) => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const close = (server: http.Server) => new Promise((resolve) => server.close(resolve));

function plainServer(nextUrl: string): http.Server {
  return createPublicServer({
    next: new URL(nextUrl),
    assets: assetTable(PLAIN_MANIFEST, "/nowhere", "/nowhere", []),
    pages: PAGES,
    navItems: async () => [{ href: "/shows", label: "Shows" }],
    health: async () => ({ report: {}, httpStatus: 200 }),
    log: () => {},
  });
}

/**
 * The plain server alone, in front of a stand-in Next.js that answers 299 (HSA-319): a page the
 * plain server draws answers 200, and any other address reaches the stand-in. It uses the real
 * main menu, keeps its stored show list, and writes each log line to `log`.
 */
export async function startPlainServerAlone(log: (line: string, error?: unknown) => void): Promise<{ origin: string; stop: () => Promise<void> }> {
  const standIn = http.createServer((_req, res) => {
    res.writeHead(299, { "Content-Type": "text/plain" });
    res.end("from Next.js");
  });
  const server = createPublicServer({
    next: new URL(await listen(standIn)),
    assets: assetTable(PLAIN_MANIFEST, "/nowhere", "/nowhere", []),
    pages: PAGES,
    navItems: mainNavItems,
    health: async () => ({ report: {}, httpStatus: 200 }),
    log,
    storePages: true,
  });
  const origin = await listen(server);
  return {
    origin,
    async stop() {
      await close(server);
      await close(standIn);
    },
  };
}

/** Two invented years of shows (`seedShowList`, with the timeline's facts on the first) and the servers over them. */
export interface TwoYears {
  fixture: ShowListFixture;
  later: ShowListFixture;
  facts: TimelineFacts;
  servers: PlainServers;
}

/**
 * Empty the database, seed two years of shows and start the servers: the year, month and day
 * pages (HSA-603) and the shows page (HSA-608) test on the same data. `stopTwoYears` undoes it.
 */
export async function startOnTwoYears(year: number, laterYear: number): Promise<TwoYears> {
  await resetDatabase(getPrisma());
  const fixture = await seedShowList({ year });
  const facts = await addTimelineFacts(fixture);
  const later = await seedShowList({ year: laterYear });
  return { fixture, later, facts, servers: await startPlainServers() };
}

export async function stopTwoYears(data: TwoYears | undefined): Promise<void> {
  await data?.servers.stop();
  await resetDatabase(getPrisma());
}

/** Start the servers, after the test has seeded its data. */
export async function startPlainServers(): Promise<PlainServers> {
  const savedAuthUrl = process.env.AUTH_URL;
  const forwarded: { url: string; headers: http.IncomingHttpHeaders }[] = [];
  const next = await startPageServer();
  // Both servers build absolute addresses from the one configured origin (`siteOrigin`).
  process.env.AUTH_URL = next.origin;
  const plain = plainServer(next.origin);
  const plainOrigin = await listen(plain);
  const standIn = http.createServer((req, res) => {
    forwarded.push({ url: req.url ?? "", headers: req.headers });
    res.writeHead(299, { "Content-Type": "text/plain" });
    res.end("from Next.js");
  });
  const plainToStandIn = plainServer(await listen(standIn));
  const standInPlainOrigin = await listen(plainToStandIn);

  return {
    next,
    plainOrigin,
    async html(origin, path) {
      const response = await fetch(`${origin}${path}`, { redirect: "manual" });
      expect(response.status, `${origin}${path}`).toBe(200);
      return response.text();
    },
    async answeredByPlain(path, headers = {}) {
      const before = forwarded.length;
      const response = await fetch(`${standInPlainOrigin}${path}`, { redirect: "manual", headers });
      await response.text();
      if (response.status === 299) {
        expect(forwarded.at(-1)?.url).toBe(path);
        return false;
      }
      expect(response.status, path).toBe(200);
      expect(forwarded.length).toBe(before);
      return true;
    },
    lastForwarded: () => forwarded.at(-1),
    async stop() {
      process.env.AUTH_URL = savedAuthUrl;
      await close(plain);
      await close(plainToStandIn);
      await close(standIn);
      await next.stop();
    },
  };
}

/** The plain server alone, in front of a stand-in Next.js: enough for a page it draws itself, with no Next.js build. */
export interface PlainAlone {
  origin: string;
  /** The HTML of a path; it must answer 200 from the plain server. */
  html(path: string): Promise<string>;
  stop(): Promise<void>;
}

/** Start the plain server alone, after the test has seeded its data. */
export async function startPlainAlone(): Promise<PlainAlone> {
  const savedAuthUrl = process.env.AUTH_URL;
  const standIn = http.createServer((_req, res) => {
    res.writeHead(299, { "Content-Type": "text/plain" });
    res.end("from Next.js");
  });
  const plain = plainServer(await listen(standIn));
  const origin = await listen(plain);
  process.env.AUTH_URL = origin;
  return {
    origin,
    async html(path) {
      const response = await fetch(`${origin}${path}`, { redirect: "manual" });
      expect(response.status, path).toBe(200);
      return response.text();
    },
    async stop() {
      process.env.AUTH_URL = savedAuthUrl;
      await close(plain);
      await close(standIn);
    },
  };
}
