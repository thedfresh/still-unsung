import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getPublicBandPage } from "@/lib/data/public/band";
import { getPublicWorkPage } from "@/lib/data/public/work";
import { getRecord } from "@/lib/data/records";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let admin: CurrentUser;
let bandId: number;
let workId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};

async function save(edits: Array<Record<string, unknown>>) {
  const result = await saveAdminChanges({ edits: edits as never, evidence: { ownKnowledge: true } }, asAdmin);
  expect(result.status).toBe("saved");
}

const pageTextRows = (fromEntityId: number) => db.backlink.findMany({ where: { fromEntityId }, orderBy: { id: "asc" } });

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const band = await db.entity.create({ data: { kind: "BAND" } });
  await db.band.create({ data: { id: band.id, name: "Invented Band", slug: "invented-band" } });
  bandId = band.id;
  const work = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: work.id, title: "Invented Tune", slug: "invented-tune", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  workId = work.id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("page text (item 144)", () => {
  it("writes and rewrites the backlinks of a page text at save", async () => {
    const band = await db.band.findFirstOrThrow({ where: { id: bandId } });
    await save([{ op: "update", type: "Band", id: bandId, rev: band.rev, fields: { pageText: "They played [[song:Invented Tune]]." } }]);
    expect((await pageTextRows(bandId)).map((r) => r.toEntityId)).toEqual([workId]);
    const again = await db.band.findFirstOrThrow({ where: { id: bandId } });
    await save([{ op: "update", type: "Band", id: bandId, rev: again.rev, fields: { pageText: "No links now." } }]);
    expect(await pageTextRows(bandId)).toEqual([]);
  });

  it("shows the record's page text on the page data, and returns it from getRecord", async () => {
    const band = await db.band.findFirstOrThrow({ where: { id: bandId } });
    await save([{ op: "update", type: "Band", id: bandId, rev: band.rev, fields: { pageText: "An invented history." } }]);
    expect((await getPublicBandPage("invented-band", 1, db))?.pageText).toBe("An invented history.");
    expect((await getRecord("Band", { id: bandId })).pageText).toBe("An invented history.");
    expect((await getPublicWorkPage("invented-tune", db))?.pageText).toBeNull();
  });

  it("lists a public record in 'mentioned in', and never a private one", async () => {
    const band = await db.band.findFirstOrThrow({ where: { id: bandId } });
    await save([{ op: "update", type: "Band", id: bandId, rev: band.rev, fields: { pageText: "They played [[song:Invented Tune]]." } }]);
    const listed = (await getPublicWorkPage("invented-tune", db))?.mentionedIn ?? [];
    expect(listed).toEqual([{ key: `page-${bandId}`, label: "Invented Band", showSlug: null, href: "/bands/invented-band" }]);

    await db.entity.update({ where: { id: bandId }, data: { isPublic: false } });
    expect((await getPublicWorkPage("invented-tune", db))?.mentionedIn).toEqual([]);
  });

  it("writes the backlinks again when an undo restores a record that page texts linked to", async () => {
    const band = await db.band.findFirstOrThrow({ where: { id: bandId } });
    await save([{ op: "update", type: "Band", id: bandId, rev: band.rev, fields: { pageText: "They played [[song:Invented Tune]]." } }]);
    const work = await db.work.findFirstOrThrow({ where: { id: workId } });
    await save([{ op: "delete", type: "Work", id: workId, rev: work.rev }]);
    expect(await pageTextRows(bandId)).toEqual([]);
    const deleted = await db.changeset.findFirstOrThrow({ orderBy: { id: "desc" } });
    expect((await undoAsAdmin(admin, deleted.id)).status).toBe("undone");
    expect((await pageTextRows(bandId)).map((r) => r.toEntityId)).toEqual([workId]);
  });
});
