// First: it mocks the Next-only imports with the plain server's stand-ins.
import { PLAIN_MANIFEST } from "../support/plain-servers";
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
import { CARDS_SLOT } from "@/public-server/stored-list";
import { seedActors } from "../support/actors";
import { seedShowList, type ShowListFixture } from "../support/public-show-list-seed";
import { resetDatabase } from "../support/reset-database";

// The plain server's stored show list (HSA-614, HSA-632) on invented shows: one built card list
// serves `/shows` and every date address. The first request builds it; later requests for any of
// these addresses use it with no read of the cards; a save makes the next request build it again;
// the page is the same with the store on and off; a signed-in visitor never gets or makes a stored
// list; and two requests at once build it once. Next.js is a stand-in: these pages are the plain
// server's own.

// Count the reads of the cards: the one whole-archive read of these pages.
vi.mock("@/lib/data/public/show-list", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/data/public/show-list")>();
  return { ...real, listEveryShowCard: vi.fn(real.listEveryShowCard) };
});

const YEAR = 1978;
/** The three addresses of the ticket: the list, a year and a range of years. */
const ADDRESSES = ["/shows", `/shows/${YEAR}`, `/shows/${YEAR - 1}-${YEAR + 1}`];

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
    assets: assetTable(PLAIN_MANIFEST, "/nowhere", "/nowhere", []),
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
  fixture = await seedShowList({ year: YEAR });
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

describe("the stored show list", () => {
  it("reads when the archive last changed from the applied saves", async () => {
    const before = await lastAppliedChange();
    await renameBeta(`Beta Renamed ${fixture.tag}`);
    const after = await lastAppliedChange();
    expect(after).not.toBeNull();
    expect(after!.getTime()).toBeGreaterThan(before?.getTime() ?? 0);
  });

  it("is read for every request when the store is off (the default)", async () => {
    const plain = await plainServer(false);
    try {
      const reads = cardReads();
      for (const path of [...ADDRESSES, ...ADDRESSES]) await page(plain.origin, path);
      expect(cardReads()).toBe(reads + 2 * ADDRESSES.length);
    } finally {
      await plain.stop();
    }
  });

  it("is built once and used by /shows and every date address, until a save changes a show's song", async () => {
    const plain = await plainServer();
    try {
      const reads = cardReads();
      const first = await page(plain.origin, "/shows");
      expect(first).toContain(fixture.names.beta);
      expect(cardReads()).toBe(reads + 1);
      for (const path of [...ADDRESSES, ...ADDRESSES]) expect(await page(plain.origin, path), path).toContain(fixture.names.beta);
      expect(await page(plain.origin, "/shows")).toBe(first);
      expect(cardReads()).toBe(reads + 1);

      const renamed = `Beta Changed ${fixture.tag}`;
      await renameBeta(renamed);
      expect(await page(plain.origin, `/shows/${YEAR}`)).toContain(renamed);
      expect(cardReads()).toBe(reads + 2);
      for (const path of ADDRESSES) expect(await page(plain.origin, path), path).toContain(renamed);
      expect(cardReads()).toBe(reads + 2);
    } finally {
      await plain.stop();
    }
  });

  it("gives the same page with the store on and off, for each address, with and without filters", async () => {
    const on = await plainServer();
    const off = await plainServer(false);
    try {
      const reads = cardReads();
      const paths = [...ADDRESSES, `/shows/${YEAR}-05`, "/shows?rec=1", `/shows?date=${YEAR - 1}--${YEAR + 1}`, `/shows/${YEAR}?setlist=1&band=ad-hoc`, "/shows?utm_source=newsletter"];
      // The two servers differ only in their port, which the head's addresses name.
      const drawn = async (origin: string, path: string) => (await page(origin, path)).replaceAll(origin, "http://site.test");
      for (const path of paths) {
        const stored = await drawn(on.origin, path);
        expect(stored, path).not.toContain(CARDS_SLOT);
        expect(stored, path).toContain(fixture.names.beta);
        expect(stored, path).toBe(await drawn(off.origin, path));
      }
      expect(cardReads()).toBe(reads + 1 + paths.length);
    } finally {
      await on.stop();
      await off.stop();
    }
  });

  it("draws a song's own list while the store is on, the same as with it off, and hands the pickers' names to Next.js (HSA-679)", async () => {
    const on = await plainServer();
    const off = await plainServer(false);
    try {
      const reads = cardReads();
      const path = `/shows?song=${fixture.slugs.alpha}`;
      const drawn = async (origin: string) => (await page(origin, path)).replaceAll(origin, "http://site.test");
      const stored = await drawn(on.origin);
      // Alpha is played at shows 2 and 4; show 3 has Beta only.
      expect(stored).toContain(`/shows/${fixture.shows[2]}`);
      expect(stored).not.toContain(`/shows/${fixture.shows[3]}"`);
      expect(stored).toBe(await drawn(off.origin));
      // A song's list loads its own shows: never the stored whole list.
      expect(cardReads()).toBe(reads);
      const picks = await fetch(`${on.origin}/api/show-picks?pick=song`);
      expect(picks.status).toBe(299);
      expect(forwarded).toContain("/api/show-picks?pick=song");
    } finally {
      await on.stop();
      await off.stop();
    }
  });

  it("is used with tracking keys and filters, with no redirect", async () => {
    const plain = await plainServer();
    try {
      const sent = forwarded.length;
      const first = await page(plain.origin, "/shows");
      const reads = cardReads();
      expect(await page(plain.origin, "/shows?utm_source=newsletter&utm_medium=email")).toBe(first);
      expect(await page(plain.origin, "/shows?fbclid=invented123")).toBe(first);
      // A filter changes the filter row and the head, not the list.
      const filtered = await page(plain.origin, "/shows?rec=1&fbclid=invented123");
      expect(filtered).not.toBe(first);
      expect(await page(plain.origin, "/shows?rec=1")).toBe(filtered);
      await page(plain.origin, `/shows/${YEAR}?setlist=1`);
      expect(cardReads()).toBe(reads);
      expect(forwarded.length).toBe(sent);
    } finally {
      await plain.stop();
    }
  });

  it("is never given to a signed-in visitor, and the list built for one is never stored", async () => {
    const plain = await plainServer();
    const session = { Cookie: "authjs.session-token=invented-token" };
    try {
      const reads = cardReads();
      await page(plain.origin, "/shows", session);
      expect(cardReads()).toBe(reads + 1);
      // Nothing was stored: the first visitor who is not signed in builds the list.
      await page(plain.origin, `/shows/${YEAR}`);
      expect(cardReads()).toBe(reads + 2);
      // A stored list exists now; the signed-in visitor still gets a list read for the request.
      await page(plain.origin, `/shows/${YEAR}`, session);
      expect(cardReads()).toBe(reads + 3);
    } finally {
      await plain.stop();
    }
  });

  it("is built once for requests at the same moment", async () => {
    const plain = await plainServer();
    try {
      const reads = cardReads();
      await Promise.all(ADDRESSES.map((path) => page(plain.origin, path)));
      expect(cardReads()).toBe(reads + 1);
    } finally {
      await plain.stop();
    }
  });
});
