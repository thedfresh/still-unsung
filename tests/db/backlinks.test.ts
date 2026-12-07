import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { rebuildBacklinks } from "@/lib/data/backlinks";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;
let bandId: number;
let workId: number;
let showId: number;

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
  showId = show.id;
  await db.show.create({ data: { id: show.id, dateYear: 1978, dateMonth: 5, dateDay: 23, showTypeId: await showTypeId() } });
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
  it("records a link to a source, by source:, album: or book: (HSA-410)", async () => {
    const entity = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id: entity.id, key: "invented-album", title: "Invented Album" } });
    await save([
      { op: "create", type: "Note", ref: "n", fields: { body: "On [[album:Invented Album]], [[source:invented album]] and [[book:Invented Album]]." } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: showId } },
    ]);
    const note = await db.note.findFirstOrThrow();
    expect((await rowsOf({ fromNoteId: note.id })).map((r) => r.toEntityId)).toEqual([entity.id]);
  });

  it("rewrites the rows when an edit adds one link and removes another", async () => {
    await save([
      { op: "create", type: "Note", ref: "n", fields: { body: "Start: [[band:Invented Band]]." } },
      { op: "create", type: "NoteAttachment", fields: { noteId: { ref: "n" }, entityId: showId } },
    ]);
    const note = await db.note.findFirstOrThrow();
    expect((await rowsOf({ fromNoteId: note.id })).map((r) => r.toEntityId)).toEqual([bandId]);
    await save([{ op: "update", type: "Note", id: note.id, rev: note.rev, fields: { body: "Now: [[song:Invented Tune]]." } }]);
    expect((await rowsOf({ fromNoteId: note.id })).map((r) => r.toEntityId)).toEqual([workId]);
  });
});

describe("rebuildBacklinks (HSA-410)", () => {
  it("records a source link from a note saved before, and a second run changes nothing", async () => {
    const entity = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id: entity.id, key: "invented-album", title: "Invented Album" } });
    // A note saved before source links were read: no row yet.
    const note = await db.note.create({ data: { body: "Heard on [[album:Invented Album]] and [[band:Invented Band]]; see https://example.test/page." } });
    const pageEntity = await db.entity.create({ data: { kind: "GUIDE_PAGE" } });
    const page = await db.guidePage.create({ data: { id: pageEntity.id, slug: "invented-guide", title: "Invented Guide", body: "See [[source:Invented Album]]." } });
    expect(await rowsOf({ fromNoteId: note.id })).toEqual([]);

    const counts = await rebuildBacklinks(db);
    expect(counts.notes).toBe(1);
    expect(counts.guidePages).toBeGreaterThanOrEqual(1);
    const rows = await rowsOf({ fromNoteId: note.id });
    expect(rows.map((r) => r.toEntityId).filter((id) => id !== null).sort()).toEqual([bandId, entity.id].sort());
    expect(rows.filter((r) => r.url !== null).map((r) => r.url)).toEqual(["https://example.test/page"]);
    expect((await rowsOf({ fromGuidePageId: page.id })).map((r) => r.toEntityId)).toEqual([entity.id]);

    await rebuildBacklinks(db);
    expect((await rowsOf({ fromNoteId: note.id })).map((r) => [r.toEntityId, r.url])).toEqual(rows.map((r) => [r.toEntityId, r.url]));
    expect(await db.backlink.count()).toBe(4);
  });

  it("removes a row whose link is no longer in the text", async () => {
    const note = await db.note.create({ data: { body: "No links now." } });
    await db.backlink.create({ data: { fromNoteId: note.id, toEntityId: bandId } });
    await rebuildBacklinks(db);
    expect(await rowsOf({ fromNoteId: note.id })).toEqual([]);
  });
});
