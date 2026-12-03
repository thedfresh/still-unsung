import { beforeEach, describe, expect, it } from "vitest";
import { resolve } from "@/lib/data/addresses";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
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
  await db.band.create({ data: { id, name: `Invented Band ${slug}`, slug } });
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

  it("answers a show with that slug before the range", async () => {
    const id = await makeShow("1978-07-15", 1978, 7, 15);
    expect(await resolve("/shows/1978-07-15", db)).toMatchObject({ type: "record", kind: "Show", id });
  });
});
