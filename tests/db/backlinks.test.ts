import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let admin: CurrentUser;
let showId: number;
let bandId: number;
let workId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
const evidence = { ownKnowledge: true };

async function save(edits: Array<Record<string, unknown>>) {
  const result = await saveAdminChanges({ edits: edits as never, evidence }, asAdmin);
  expect(result.status).toBe("saved");
}

const rowsOf = (where: object) => db.backlink.findMany({ where, orderBy: { id: "asc" } });

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const show = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id: show.id, dateYear: 1978, dateMonth: 5, dateDay: 23 } });
  showId = show.id;
  const band = await db.entity.create({ data: { kind: "BAND" } });
  await db.band.create({ data: { id: band.id, name: "Invented Band" } });
  bandId = band.id;
  const work = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: work.id, title: "Invented Tune", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  workId = work.id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("backlinks are written at save (item 52)", () => {
  it("writes rows for a new note, with no repeats and none for unknown links", async () => {
    await save([
      {
        op: "create",
        type: "Note",
        fields: { body: "See [[1978-05-23]] and [[1978-05-23|again]], [[song:invented tune]], [[band:Nobody Here]], https://example.test/a." },
      },
    ]);
    const note = await db.note.findFirstOrThrow();
    const rows = await rowsOf({ fromNoteId: note.id });
    expect(rows.flatMap((r) => (r.toEntityId === null ? [] : [r.toEntityId])).sort()).toEqual([showId, workId].sort());
    expect(rows.flatMap((r) => (r.url === null ? [] : [r.url]))).toEqual(["https://example.test/a"]);
  });

  it("rewrites the rows when an edit adds one link and removes another", async () => {
    await save([{ op: "create", type: "Note", fields: { body: "Start: [[band:Invented Band]]." } }]);
    const note = await db.note.findFirstOrThrow();
    expect((await rowsOf({ fromNoteId: note.id })).map((r) => r.toEntityId)).toEqual([bandId]);
    await save([{ op: "update", type: "Note", id: note.id, rev: note.rev, fields: { body: "Now: [[song:Invented Tune]]." } }]);
    expect((await rowsOf({ fromNoteId: note.id })).map((r) => r.toEntityId)).toEqual([workId]);
  });

  it("removes the rows when the note is deleted", async () => {
    await save([{ op: "create", type: "Note", fields: { body: "[[band:Invented Band]] https://example.test/b" } }]);
    const note = await db.note.findFirstOrThrow();
    expect(await db.backlink.count({ where: { fromNoteId: note.id } })).toBe(2);
    await save([{ op: "delete", type: "Note", id: note.id, rev: note.rev }]);
    expect(await db.backlink.count()).toBe(0);
  });

  it("does the same for a guide page, and a guide can link another guide", async () => {
    await save([{ op: "create", type: "GuidePage", ref: "g", fields: { title: "Field guide", slug: "field-guide", body: "See [[band:Invented Band]]." } }]);
    const guide = await db.guidePage.findUniqueOrThrow({ where: { slug: "field-guide" } });
    expect((await rowsOf({ fromGuidePageId: guide.id })).map((r) => r.toEntityId)).toEqual([bandId]);
    await save([{ op: "create", type: "GuidePage", fields: { title: "Second", slug: "second", body: "Back to [[guide:field-guide#top]]." } }]);
    const second = await db.guidePage.findUniqueOrThrow({ where: { slug: "second" } });
    expect((await rowsOf({ fromGuidePageId: second.id })).map((r) => r.toEntityId)).toEqual([guide.id]);
    await save([{ op: "update", type: "GuidePage", id: guide.id, rev: guide.rev, fields: { body: "No links now." } }]);
    expect(await rowsOf({ fromGuidePageId: guide.id })).toHaveLength(0);
    await save([{ op: "delete", type: "GuidePage", id: second.id, rev: second.rev }]);
    expect(await db.backlink.count()).toBe(0);
  });
});
