import { beforeEach, describe, expect, it } from "vitest";
import { resolve } from "@/lib/data/addresses";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let admin: CurrentUser;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

async function makeBand(slug: string, isPublic = true): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "BAND", isPublic } });
  await db.band.create({ data: { id, name: `Invented Band ${slug}`, slug } });
  return id;
}

async function makeShow(slug: string, year: number, month: number, day: number): Promise<number> {
  const { id } = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id, dateYear: year, dateMonth: month, dateDay: day, slug } });
  return id;
}

/** Rename a band through the save. Its slug follows the name (HSA-299): "Second Name" gives `second-name`. */
async function rename(id: number, name: string): Promise<void> {
  const band = await db.band.findUniqueOrThrow({ where: { id } });
  const result = await saveAdminChanges(
    { edits: [{ op: "update", type: "Band", id, rev: band.rev, fields: { name } }], evidence: { ownKnowledge: true } },
    asAdmin,
  );
  expect(result.status).toBe("saved");
}

beforeEach(async () => {
  await resetDatabase(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
});

describe("resolve: records", () => {
  it("answers a current slug with the record", async () => {
    const id = await makeBand("roadhog");
    expect(await resolve("/bands/roadhog", db)).toEqual({ type: "record", kind: "Band", id, path: "/bands/roadhog" });
  });

  it("answers a private record, and an unknown slug, as not found", async () => {
    await makeBand("hidden-band", false);
    expect(await resolve("/bands/hidden-band", db)).toEqual({ type: "not-found" });
    expect(await resolve("/bands/nobody", db)).toEqual({ type: "not-found" });
    expect(await resolve("/nowhere/x", db)).toEqual({ type: "not-found" });
  });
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

  it("answers a path the record takes back with the record, not a loop", async () => {
    const id = await makeBand("name-a");
    await rename(id, "Name B");
    await rename(id, "Name A");
    expect(await resolve("/bands/name-a", db)).toMatchObject({ type: "record", id });
    expect(await resolve("/bands/name-b", db)).toEqual({ type: "redirect", status: 301, to: "/bands/name-a" });
  });

  it("gives an old-site address one 301 to the address today", async () => {
    const bandId = await makeBand("roadhog");
    const showId = await makeShow("1978-07-15", 1978, 7, 15);
    await db.address.createMany({
      data: [
        { path: "/band/roadhog-old", entityId: bandId },
        { path: "/event/1978-07-15-old", entityId: showId },
      ],
    });
    expect(await resolve("/band/roadhog-old", db)).toEqual({ type: "redirect", status: 301, to: "/bands/roadhog" });
    expect(await resolve("/event/1978-07-15-old", db)).toEqual({ type: "redirect", status: 301, to: "/shows/1978-07-15" });
  });

  it("gives 410 for a deleted record", async () => {
    const id = await makeBand("short-lived");
    await db.address.create({ data: { path: "/band/short-lived", entityId: id } });
    await db.band.delete({ where: { id } });
    await db.entity.delete({ where: { id } });
    expect(await resolve("/band/short-lived", db)).toEqual({ type: "gone" });
  });

  it("gives 410 for the current path of a deleted record, and an undo restores it", async () => {
    const id = await makeBand("deleted-band");
    const band = await db.band.findUniqueOrThrow({ where: { id } });
    const result = await saveAdminChanges(
      { edits: [{ op: "delete", type: "Band", id, rev: band.rev }], evidence: { ownKnowledge: true } },
      asAdmin,
    );
    if (result.status !== "saved") throw new Error("delete was not saved");
    expect(await resolve("/bands/deleted-band", db)).toEqual({ type: "gone" });

    const undone = await undoAsAdmin(admin, result.changesetId);
    expect(undone.status).toBe("undone");
    expect(await resolve("/bands/deleted-band", db)).toEqual({ type: "record", kind: "Band", id, path: "/bands/deleted-band" });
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

  it("answers a show with that slug before the range", async () => {
    const id = await makeShow("1978-07-15", 1978, 7, 15);
    expect(await resolve("/shows/1978-07-15", db)).toMatchObject({ type: "record", kind: "Show", id });
  });

  it("answers a bad date, and a range of two dates, as not found", async () => {
    expect(await resolve("/shows/1978-13", db)).toEqual({ type: "not-found" });
    expect(await resolve("/shows/1978--1980", db)).toEqual({ type: "not-found" });
    expect(await resolve("/songs/1978", db)).toEqual({ type: "not-found" });
  });
});

describe("resolve: placeholders", () => {
  it("answers each empty placeholder with a 302 to home", async () => {
    for (const path of ["/hunter", "/blog", "/published-works", "/guides/deep-dives", "/guides/researchers"]) {
      expect(await resolve(path, db)).toEqual({ type: "redirect", status: 302, to: "/" });
    }
  });
});
