// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_ISLANDS } from "../support/plain-servers";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { applyChanges } from "@/lib/data/changes/apply";
import { lastAppliedChange } from "@/lib/data/changes/last-change";
import { listEveryShowCard } from "@/lib/data/public/show-list";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { assetTable } from "@/public-server/assets";
import { PAGES } from "@/public-server/pages";
import { createPublicServer } from "@/public-server/server";
import { seedActors } from "../support/actors";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";
import { resetDatabase } from "../support/reset-database";

// The plain server's stored /shows page (HSA-614) on invented shows: the page is drawn once and
// sent again with no read of the cards; a save makes the next request draw it again; tracking keys
// share the stored page; a signed-in visitor never gets or makes a stored page; and two requests
// at once draw it once. Next.js is a stand-in: the shows page is the plain server's own.

// Count the reads of the cards: the one whole-archive read of the page.
vi.mock("@/lib/data/public/show-list", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/data/public/show-list")>();
  return { ...real, listEveryShowCard: vi.fn(real.listEveryShowCard) };
});

const db = getPrisma();
const cardReads = () => vi.mocked(listEveryShowCard).mock.calls.length;
let fixture: ShowListFixture;
let admin: CurrentUser;
let next: http.Server;
let base = "";
const forwarded: string[] = [];

/** A new plain server, so each test starts with nothing stored. The store is on unless `storePages` is false. */
async function plainServer(storePages = true): Promise<{ origin: string; stop: () => Promise<void> }> {
  const server = createPublicServer({
    next: new URL(base),
    assets: assetTable({ stylesheet: "/_public/styles.test.css", islands: PLAIN_ISLANDS, images: {}, files: [] }, "/nowhere", "/nowhere", []),
    pages: PAGES,
    navItems: async () => [{ href: "/shows", label: "Shows" }],
    health: async () => ({ report: {}, httpStatus: 200 }),
    log: (line, error) => console.error(line, error),
    storePages,
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((resolve) => server.close(() => resolve())) };
}

async function page(origin: string, path: string, headers: Record<string, string> = {}): Promise<string> {
  const response = await fetch(`${origin}${path}`, { headers, redirect: "manual" });
  expect(response.status, path).toBe(200);
  return response.text();
}

/** Rename the fixture's second song through the shared save, as a curator does. */
async function renameBeta(title: string): Promise<void> {
  const work = await db.work.findFirstOrThrow({ where: { title: fixture.names.beta } });
  const result = await saveAdminChanges({ edits: [{ op: "update", type: "Work", id: work.id, rev: work.rev, fields: { title } }], evidence: { ownKnowledge: true } }, async () => admin);
  // A new title moves the song's address, so the save shows its preview first; the curator applies it.
  if (result.status !== "preview") throw new Error(`save failed: ${JSON.stringify(result)}`);
  const applied = await applyChanges(admin, result.token);
  if (!applied.ok) throw new Error(`apply failed: ${JSON.stringify(applied)}`);
  fixture.names.beta = title;
}

beforeAll(async () => {
  await resetDatabase(db);
  fixture = await seedShowList({ year: 1982 });
  ({ admin } = await seedActors());
  next = http.createServer((req, res) => {
    forwarded.push(req.url ?? "");
    res.writeHead(299, { "Content-Type": "text/plain" });
    res.end("from Next.js");
  });
  await new Promise<void>((resolve) => next.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(next.address() as AddressInfo).port}`;
}, 60_000);

afterAll(async () => {
  await new Promise((resolve) => next.close(resolve));
  await resetDatabase(db);
});

describe("the stored /shows page", () => {
  it("reads when the archive last changed from the applied saves", async () => {
    const before = await lastAppliedChange();
    await renameBeta(`Beta Renamed ${fixture.tag}`);
    const after = await lastAppliedChange();
    expect(after).not.toBeNull();
    expect(after!.getTime()).toBeGreaterThan(before?.getTime() ?? 0);
  });

  it("is drawn for every request when the store is off (the default)", async () => {
    const plain = await plainServer(false);
    try {
      const reads = cardReads();
      await page(plain.origin, "/shows");
      await page(plain.origin, "/shows");
      expect(cardReads()).toBe(reads + 2);
    } finally {
      await plain.stop();
    }
  });

  it("is drawn once and sent again with no read of the cards, until a save changes a show's song", async () => {
    const plain = await plainServer();
    try {
      const reads = cardReads();
      const first = await page(plain.origin, "/shows");
      expect(first).toContain(fixture.names.beta);
      expect(cardReads()).toBe(reads + 1);
      expect(await page(plain.origin, "/shows")).toBe(first);
      expect(cardReads()).toBe(reads + 1);

      const renamed = `Beta Changed ${fixture.tag}`;
      await renameBeta(renamed);
      const after = await page(plain.origin, "/shows");
      expect(after).toContain(renamed);
      expect(cardReads()).toBe(reads + 2);
    } finally {
      await plain.stop();
    }
  });

  it("sends the same stored page for addresses with utm_source or fbclid, with no redirect", async () => {
    const plain = await plainServer();
    try {
      const sent = forwarded.length;
      const first = await page(plain.origin, "/shows");
      const reads = cardReads();
      expect(await page(plain.origin, "/shows?utm_source=newsletter&utm_medium=email")).toBe(first);
      expect(await page(plain.origin, "/shows?fbclid=invented123")).toBe(first);
      // A filter address has its own page; a tracking key beside it changes nothing.
      const filtered = await page(plain.origin, "/shows?rec=1&fbclid=invented123");
      expect(filtered).not.toBe(first);
      expect(await page(plain.origin, "/shows?rec=1")).toBe(filtered);
      expect(cardReads()).toBe(reads + 1);
      expect(forwarded.length).toBe(sent);
    } finally {
      await plain.stop();
    }
  });

  it("never sends a stored page to a signed-in visitor, and never stores the page drawn for one", async () => {
    const plain = await plainServer();
    const session = { Cookie: "authjs.session-token=invented-token" };
    try {
      const reads = cardReads();
      await page(plain.origin, "/shows", session);
      expect(cardReads()).toBe(reads + 1);
      // Nothing was stored: the first visitor who is not signed in draws the page.
      await page(plain.origin, "/shows");
      expect(cardReads()).toBe(reads + 2);
      // A stored page exists now; the signed-in visitor still gets a page drawn for the request.
      await page(plain.origin, "/shows", session);
      expect(cardReads()).toBe(reads + 3);
    } finally {
      await plain.stop();
    }
  });

  it("is drawn once for two requests at the same moment", async () => {
    const plain = await plainServer();
    try {
      const reads = cardReads();
      const [a, b] = await Promise.all([page(plain.origin, "/shows"), page(plain.origin, "/shows?utm_campaign=winter")]);
      expect(b).toBe(a);
      expect(cardReads()).toBe(reads + 1);
    } finally {
      await plain.stop();
    }
  });
});
