import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { agentActor } from "../support/actors";
import { applyChanges } from "@/lib/data/changes/apply";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { previewChanges } from "@/lib/data/changes/preview";
import { getShowEditData } from "@/lib/data/shows/edit";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { draftOfData, editsOf, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { addBill, addNote, addSegment, addSet, patchSegment, removeNote } from "@/lib/shows/draft-ops";
import { BLANK_SEGMENT } from "@/lib/shows/edit-edits";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
let admin: CurrentUser;
let showId: number;
let bandId: number;
let workId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
const own = { ownKnowledge: true };

const load = async () => (await getShowEditData(showId))!;
const setTypes = async () => (await load()).setTypes;

/** What the page does on load: the stored show is the base and the working copy. */
const open = async () => draftOfData(await load());

/**
 * Save a draft as the editor does: the ticked changes (all by default) go as the edits of one
 * shared admin save. The save must make exactly one changeset.
 */
async function save(base: DraftDoc, work: DraftDoc, only?: string[]) {
  const changes = buildChanges(base, work, await setTypes());
  const keys = new Set(only ?? changes.map((c) => c.key));
  const bad = changes.find((c) => c.error);
  if (bad) throw new Error(bad.error);
  const before = await db.changeset.count();
  const result = await saveAdminChanges({ edits: editsOf(changes, keys), evidence: own }, asAdmin);
  expect(result.status, JSON.stringify(result)).toBe("saved");
  expect(await db.changeset.count()).toBe(before + 1);
  return db.changeset.findFirstOrThrow({ orderBy: { id: "desc" }, include: { items: true } });
}

/** Edit the show through the draft, save it, and read the show again. */
async function change(edit: (doc: DraftDoc) => DraftDoc) {
  const base = await open();
  const set = await save(base, edit(base));
  return { set, show: await load() };
}

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  const show = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id: show.id, dateYear: 1978, dateMonth: 5, dateDay: 23, showTypeId: await showTypeId() } });
  showId = show.id;
  const band = await db.entity.create({ data: { kind: "BAND" } });
  await db.band.create({ data: { id: band.id, name: "The Test Band" } });
  bandId = band.id;
  const work = await db.entity.create({ data: { kind: "WORK" } });
  await db.work.create({ data: { id: work.id, title: "Test Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  workId = work.id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("bill and notes", () => {

  it("keeps a removed note that another record still uses", async () => {
    await change((d) => addNote(d, "A shared remark.", false));
    const note = (await load()).notes[0];
    await db.noteAttachment.create({ data: { noteId: note.noteId, entityId: bandId } });
    const shared = (await load()).notes[0];
    expect(shared.alsoAttachedTo).toBe(1);
    await change((d) => removeNote(d, `note-${shared.attachmentId}`));
    expect((await load()).notes).toHaveLength(0);
    expect(await db.note.count({ where: { id: note.noteId } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { noteId: note.noteId, entityId: bandId } })).toBe(1);
  });
});

describe("the MCP server and the editor", () => {
  const typeId = async () => (await db.setType.findFirstOrThrow()).id;

  it("takes the edits a draft builds in its preview, unchanged", async () => {
    const base = await open();
    let work = { ...base, show: { ...base.show, fields: { ...base.show.fields, billedAs: "Flyer" } } };
    work = addBill(work, { kind: "band", id: bandId }, "The Test Band", "OPENER", "POSSIBLE");
    work = addSegment(addSet(work, await typeId()), "set-new2", { kind: "end" }, { ...BLANK_SEGMENT, summary: "talk", workId }, null);
    work = addSegment(work, "set-new2", { kind: "end" }, { ...BLANK_SEGMENT, summary: "part" }, null);
    work = addNote(work, "Remark.", true);
    const changes = buildChanges(base, work, await setTypes());
    const edits = editsOf(changes, new Set(changes.map((c) => c.key)));
    const preview = await previewChanges(agentActor(admin.id), { evidence: own, edits });
    expect(preview.warnings).toEqual([]);
    expect(preview.conflicts).toEqual([]);
    expect(preview.token).toBeTruthy();
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(0);
    const applied = await applyChanges(agentActor(admin.id), preview.token as string);
    expect(applied.ok).toBe(true);
    expect((await load()).sets[0].segments.map((s) => s.number)).toEqual(["1", "2"]);
  });

  it("lets the editor change a show that an MCP edit changed, and sees an MCP edit made after the draft began as a conflict", async () => {
    await change((d) => addSegment(addSet(d, 1), "set-new1", { kind: "end" }, { ...BLANK_SEGMENT, summary: "from the start" }, null));
    const segment = (await load()).sets[0].segments[0];
    const mcp = async (summary: string, rev: number) => {
      const preview = await previewChanges(agentActor(admin.id), { evidence: own, edits: [{ op: "update", type: "Segment", id: segment.id, rev, fields: { summary } }] });
      expect(preview.token).toBeTruthy();
      expect((await applyChanges(agentActor(admin.id), preview.token as string)).ok).toBe(true);
    };
    // The draft starts before the MCP edit.
    const staleBase = await open();
    await mcp("by an agent", segment.rev);
    // A draft that starts after it works from the new version.
    const { show } = await change((d) => patchSegment(d, d.sets[0].key, `seg-${segment.id}`, { values: { ...d.sets[0].segments[0].values, summary: "by the editor" } }));
    expect(show.sets[0].segments[0].summary).toBe("by the editor");
    // The draft that began earlier shows the conflict, and nothing is written.
    const stale = patchSegment(staleBase, staleBase.sets[0].key, `seg-${segment.id}`, { values: { ...staleBase.sets[0].segments[0].values, summary: "too late" } });
    const edits = editsOf(buildChanges(staleBase, stale, show.setTypes), new Set([`seg-${segment.id}`]));
    const result = await saveAdminChanges({ edits, evidence: own }, asAdmin);
    expect(result.status).toBe("conflict");
    expect((await load()).sets[0].segments[0].summary).toBe("by the editor");
  });
});
