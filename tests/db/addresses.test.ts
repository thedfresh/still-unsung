import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { resolve } from "@/lib/data/addresses";
import { applyAdminPreview, saveAdminChanges } from "@/lib/data/changes/admin-save";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

async function makeBand(slug: string, isPublic = true): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "BAND", isPublic } });
  // One of Hunter's bands, so it has a page (`bandPageWhere`).
  await db.band.create({ data: { id, name: `Invented Band ${slug}`, slug, isHunterBand: true } });
  return id;
}

async function makeShow(slug: string, year: number, month: number, day: number): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id, dateYear: year, dateMonth: month, dateDay: day, slug, showTypeId: await showTypeId() } });
  return id;
}

/** Rename a band through the save. Its slug follows the name (HSA-299): "Second Name" gives `second-name`. */
async function rename(id: number, name: string): Promise<void> {
  const band = await db.band.findUniqueOrThrow({ where: { id } });
  let result = await saveAdminChanges(
    { edits: [{ op: "update", type: "Band", id, rev: band.rev, fields: { name } }], evidence: { ownKnowledge: true } },
    asAdmin,
  );
  // A save that changes an address returns its preview (HSA-323); the editor's Save applies it.
  if (result.status === "preview") result = await applyAdminPreview({ token: result.token }, asAdmin);
  expect(result.status).toBe("saved");
}

beforeEach(async () => {
  await resetDatabase(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
});

describe("resolve: old addresses", () => {
  it("forwards the first address of a record renamed twice in one hop", async () => {
    const id = await makeBand("first-name");
    await rename(id, "Second Name");
    await rename(id, "Third Name");
    const expected = { type: "redirect", status: 301, to: "/bands/third-name" };
    expect(await resolve("/bands/first-name", db)).toEqual(expected);
    expect(await resolve("/bands/second-name", db)).toEqual(expected);
    expect(await resolve("/bands/third-name", db)).toMatchObject({ type: "record", id });
  });

  it("gives 410 for a deleted record", async () => {
    const id = await makeBand("short-lived");
    await db.address.create({ data: { path: "/band/short-lived", entityId: id } });
    await db.band.delete({ where: { id } });
    await db.entity.delete({ where: { id } });
    expect(await resolve("/band/short-lived", db)).toEqual({ type: "gone" });
  });

  it("does not forward to a private record", async () => {
    const id = await makeBand("later-hidden", false);
    await db.address.create({ data: { path: "/band/later-hidden-old", entityId: id } });
    expect(await resolve("/band/later-hidden-old", db)).toEqual({ type: "not-found" });
  });
});

describe("resolve: dates under /shows", () => {
  it("resolves a day, a month and a year to their ranges", async () => {
    const day = await resolve("/shows/1978-07-15", db);
    const month = await resolve("/shows/1978-07", db);
    const year = await resolve("/shows/1978", db);
    expect(day).toMatchObject({ type: "range", period: { from: { year: 1978, month: 7, day: 15 }, to: { year: 1978, month: 7, day: 15 } } });
    expect(month).toMatchObject({ type: "range", period: { from: { year: 1978, month: 7, day: null } } });
    expect(year).toMatchObject({ type: "range", period: { from: { year: 1978, month: null, day: null } } });
  });

  it("resolves a range (HSA-631), and sends another way to write a period to its own address", async () => {
    expect(await resolve("/shows/1977-1979", db)).toMatchObject({ type: "range", period: { from: { year: 1977, month: null }, to: { year: 1979, month: null } } });
    expect(await resolve("/shows/1978-05--1978-08", db)).toMatchObject({ type: "range", period: { from: { year: 1978, month: 5 }, to: { year: 1978, month: 8 } } });
    expect(await resolve("/shows/1977--1979", db)).toEqual({ type: "redirect", status: 301, to: "/shows/1977-1979" });
    expect(await resolve("/shows/1978--1978", db)).toEqual({ type: "redirect", status: 301, to: "/shows/1978" });
    expect(await resolve("/shows/1979-1977", db)).toEqual({ type: "not-found" });
  });

  it("answers a show with that slug before the range", async () => {
    const id = await makeShow("1978-07-15", 1978, 7, 15);
    expect(await resolve("/shows/1978-07-15", db)).toMatchObject({ type: "record", kind: "Show", id });
  });
});

describe("resolve: the old site's other addresses", () => {
  it("forwards the old numeric show address to the show, and keeps a number that is a year a year", async () => {
    const id = await makeShow("1979-01-20", 1979, 1, 20);
    await db.show.update({ where: { id }, data: { legacyId: "events:42" } });
    expect(await resolve("/shows/42", db)).toEqual({ type: "redirect", status: 301, to: "/shows/1979-01-20" });
    expect(await resolve("/shows/43", db)).toEqual({ type: "not-found" });
    expect(await resolve("/shows/1979", db)).toMatchObject({ type: "range" });
  });

  it("sends each bare old index to its list with one 301, /beta home with a 301, and /design gone", async () => {
    const lists = { "/event": "/shows", "/song": "/songs", "/venue": "/places", "/band": "/bands", "/musician": "/bands", "/people": "/bands" };
    for (const [path, to] of Object.entries(lists)) expect(await resolve(path, db), path).toEqual({ type: "redirect", status: 301, to });
    expect(await resolve("/beta", db)).toEqual({ type: "redirect", status: 301, to: "/" });
    expect(await resolve("/design", db)).toEqual({ type: "gone" });
  });
});

describe("resolve: old records folded into another (HSA-482)", () => {
  async function makePlace(slug: string, legacyId: string | null): Promise<number> {
    const { id } = await db.entity.create({ data: { kind: "PLACE" } });
    await db.place.create({ data: { id, slug, legacyId } });
    return id;
  }

  it("forwards to the record that holds the old one, by its old id, also where the address says gone", async () => {
    await makePlace("invented-club", "venues:40");
    const show = await makeShow("1979-09-24", 1979, 9, 24);
    await db.show.update({ where: { id: show }, data: { legacyId: "events:148" } });
    await db.address.create({ data: { path: "/venue/the-door-washington-dc", entityId: null } });
    expect(await resolve("/venue/the-door-washington-dc", db)).toEqual({ type: "redirect", status: 301, to: "/places/invented-club" });
    expect(await resolve("/event/1979-09-24-late", db)).toEqual({ type: "redirect", status: 301, to: "/shows/1979-09-24" });
  });

  it("follows a record named by its address in one hop, before and after a rename", async () => {
    const id = await makePlace("o-t-price-s-music-hall", null);
    const old = "/venue/ot-price-s-cleveland-oh";
    expect(await resolve(old, db)).toEqual({ type: "redirect", status: 301, to: "/places/o-t-price-s-music-hall" });
    await db.place.update({ where: { id }, data: { slug: "ot-prices-music-hall" } });
    await db.address.create({ data: { path: "/places/o-t-price-s-music-hall", entityId: id } });
    expect(await resolve(old, db)).toEqual({ type: "redirect", status: 301, to: "/places/ot-prices-music-hall" });
  });

  it("is not found when the record is private or missing", async () => {
    const id = await makePlace("invented-club", "venues:7");
    await db.entity.update({ where: { id }, data: { isPublic: false } });
    expect(await resolve("/venue/main-point-ardmore-pa", db)).toEqual({ type: "not-found" });
    expect(await resolve("/song/murder-ballads-medley", db)).toEqual({ type: "not-found" });
  });
});

describe("the proxy: the show page's views (HSA-381)", () => {
  it("answers ?view=details with one 301 to ?view=verbose, the old compact and complete with one 301 to the plain address, and lets ?view=verbose and ?view=sources through", async () => {
    await makeShow("1981-03-04-test", 1981, 3, 4);
    const details = await proxy(new NextRequest("http://localhost/shows/1981-03-04-test?view=details"));
    expect(details.status).toBe(301);
    expect(details.headers.get("location")).toBe("http://localhost/shows/1981-03-04-test?view=verbose");
    const tagged = await proxy(new NextRequest("http://localhost/shows/1981-03-04-test?view=details&utm_source=x"));
    expect(tagged.headers.get("location")).toBe("http://localhost/shows/1981-03-04-test?view=verbose&utm_source=x");
    // HSA-567: "Complete" names the default view now; both old names open it at the plain address.
    for (const view of ["compact", "complete"]) {
      const answer = await proxy(new NextRequest(`http://localhost/shows/1981-03-04-test?view=${view}&utm_source=x`));
      expect(answer.status, view).toBe(301);
      expect(answer.headers.get("location"), view).toBe("http://localhost/shows/1981-03-04-test?utm_source=x");
    }
    for (const view of ["verbose", "sources"]) {
      const answer = await proxy(new NextRequest(`http://localhost/shows/1981-03-04-test?view=${view}`));
      expect(answer.headers.get("location"), view).toBeNull();
      expect(answer.headers.get("x-middleware-next"), view).toBe("1");
    }
  });
});

describe("resolve: guide pages", () => {
  async function makeGuidePage(slug: string, isPublic = true): Promise<number> {
    const { id } = await db.entity.create({ data: { kind: "GUIDE_PAGE", isPublic } });
    await db.guidePage.create({ data: { id, title: `Invented ${slug}`, body: "Invented text.", slug } });
    return id;
  }

  it("sends the old getting-started guide to the about page until a public page has that address", async () => {
    await makeGuidePage("getting-started", false);
    expect(await resolve("/guides/getting-started", db)).toEqual({ type: "redirect", status: 302, to: "/about" });
  });

  it("answers a public guide page at its address, sends about to its fixed address, and hides a private page", async () => {
    const id = await makeGuidePage("getting-started");
    await makeGuidePage("about");
    await makeGuidePage("agent-import-rules", false);
    expect(await resolve("/guides/getting-started", db)).toMatchObject({ type: "record", kind: "GuidePage", id });
    expect(await resolve("/guides/about", db)).toEqual({ type: "redirect", status: 301, to: "/about" });
    expect(await resolve("/guides/agent-import-rules", db)).toEqual({ type: "not-found" });
  });

  it("forwards the old /hunter to the Field Guide for good, in one step; the other placeholders still go home (HSA-667)", async () => {
    await makeGuidePage("field-guide");
    expect(await resolve("/hunter", db)).toEqual({ type: "redirect", status: 301, to: "/guides/field-guide" });
    expect(await resolve("/guides/field-guide", db)).toMatchObject({ type: "record", kind: "GuidePage" });
    for (const path of ["/blog", "/published-works", "/guides/deep-dives", "/guides/researchers"]) {
      expect(await resolve(path, db), path).toEqual({ type: "redirect", status: 302, to: "/" });
    }
  });
});
