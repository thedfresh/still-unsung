import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { listTapesWanted } from "@/lib/data/public/tapes-wanted";
import { getRecord } from "@/lib/data/records";
import { getShowEditData } from "@/lib/data/shows/edit";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { draftOfData, editsOf, type DraftDoc } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { setTapeWant } from "@/lib/shows/draft-tape-want";
import { seedActors } from "../support/actors";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { resetDatabase } from "../support/reset-database";
import { addSetlist, addShow, addSong, entity, row, testSetType } from "../support/show-builder";

// HSA-628: the tapes page entry in the show editor and the agent server. The editor's draft saves
// each choice, reason and note as one changeset; Undo takes it back; an empty entry is deleted.
// The agent sets the same fields through preview and apply, and reads them with get_record.
// Invented shows only.

const db = getPrisma();
const own = { ownKnowledge: true };
const SECRET = "Invented private reason";
/** The signed-in admin and agent of each test. */
let users: { admin: CurrentUser; agent: CurrentUser };

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  users = await seedActors();
});
afterAll(() => db.$disconnect());

/** A public show on its own date, with a one-song setlist unless `setlist` is false. */
async function showWith(slug: string, year: number | null, setlist = true): Promise<number> {
  const showId = await addShow({ slug, year, month: year === null ? null : 4, day: year === null ? null : 5 });
  if (setlist) await addSetlist(showId, await testSetType(slug), [{ workId: await addSong(`Song ${slug}`) }]);
  return showId;
}

const load = async (showId: number) => (await getShowEditData(showId))!;

/** Save the draft as the editor does: every change as the edits of one shared admin save. Returns the changeset ID. */
async function save(base: DraftDoc, work: DraftDoc): Promise<number> {
  const data = await load(base.showId);
  const changes = buildChanges(base, work, data.setTypes, null, [], data.instruments);
  expect(changes.find((c) => c.error)).toBeUndefined();
  const before = await db.changeset.count();
  const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: own }, async () => users.admin);
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  expect(await db.changeset.count()).toBe(before + 1);
  return result.changesetId;
}

/** Open the show in the editor, change the tapes entry, and save. */
async function edit(showId: number, patch: Parameters<typeof setTapeWant>[1]): Promise<number> {
  const base = draftOfData(await load(showId));
  return save(base, setTapeWant(base, patch));
}

const stored = (showId: number) => db.showTapeWant.findUnique({ where: { showId }, select: { choice: true, reason: true, note: true } });

describe("the show editor's read of the tapes entry", () => {
  it("gives what the rule reads of the stored show: songs and no recording, a recording, and neither", async () => {
    const wanted = await showWith("1972-04-05", 1972);
    const taped = await showWith("1972-05-05", 1972);
    await row("recordings", ["id", "showId"], [await entity("RECORDING"), taped]);
    const bare = await showWith("undated-show", null, false);
    expect((await load(wanted)).tapeWantFacts).toEqual({ hasSongs: true, allFromMemory: false, hasRecording: false, hasYear: true });
    expect((await load(taped)).tapeWantFacts).toEqual({ hasSongs: true, allFromMemory: false, hasRecording: true, hasYear: true });
    expect((await load(bare)).tapeWantFacts).toEqual({ hasSongs: false, allFromMemory: false, hasRecording: false, hasYear: false });
    expect((await load(wanted)).tapeWant).toBeNull();
  });
});

describe("the tapes entry saved from the show editor", () => {
  it("writes each choice, a reason and a note as one changeset each, and Undo restores the state before", async () => {
    const showId = await showWith("1972-04-05", 1972);

    const first = await edit(showId, { choice: "NEVER", reason: SECRET });
    expect(await stored(showId)).toEqual({ choice: "NEVER", reason: SECRET, note: null });
    expect(await listTapesWanted("setlist", db)).toEqual([]);

    const second = await edit(showId, { choice: "ALWAYS", note: "Invented public note." });
    expect(await stored(showId)).toEqual({ choice: "ALWAYS", reason: SECRET, note: "Invented public note." });

    const third = await edit(showId, { choice: "AUTOMATIC" });
    // Automatic keeps no reason: the editor hides it.
    expect(await stored(showId)).toEqual({ choice: "AUTOMATIC", reason: null, note: "Invented public note." });
    const page = await listTapesWanted("setlist", db);
    expect(page.map((one) => one.note)).toEqual(["Invented public note."]);

    expect((await undoAsAdmin(users.admin,third)).status).toBe("undone");
    expect(await stored(showId)).toEqual({ choice: "ALWAYS", reason: SECRET, note: "Invented public note." });
    expect((await undoAsAdmin(users.admin,second)).status).toBe("undone");
    expect(await stored(showId)).toEqual({ choice: "NEVER", reason: SECRET, note: null });
    expect((await undoAsAdmin(users.admin,first)).status).toBe("undone");
    expect(await stored(showId)).toBeNull();
  });

  it("leaves no entry behind when the choice goes back to Automatic with no note, and Undo brings it back", async () => {
    const showId = await showWith("1972-04-05", 1972);
    await edit(showId, { choice: "NEVER", reason: SECRET, note: "Invented note." });
    const removal = await edit(showId, { choice: "AUTOMATIC", note: "" });
    expect(await db.showTapeWant.count()).toBe(0);
    // The editor opens the show with nothing to save.
    const reopened = draftOfData(await load(showId));
    expect(reopened.tapeWants).toEqual([]);
    expect(buildChanges(reopened, reopened, [])).toEqual([]);
    expect((await undoAsAdmin(users.admin,removal)).status).toBe("undone");
    expect(await stored(showId)).toEqual({ choice: "NEVER", reason: SECRET, note: "Invented note." });
  });

  it("saves the check box \"A tape is known to exist\", reads it back, and Undo restores it (HSA-646)", async () => {
    const showId = await showWith("1972-04-05", 1972);
    await edit(showId, { tapeKnown: true });
    expect(await db.showTapeWant.findUnique({ where: { showId }, select: { choice: true, note: true, tapeKnown: true } })).toEqual({ choice: "AUTOMATIC", note: null, tapeKnown: true });
    expect((await load(showId)).tapeWant).toMatchObject({ tapeKnown: true });
    // Marked, with a setlist and no recording: in the section, not in the list below.
    expect((await listTapesWanted("setlist", db)).map((one) => one.section)).toEqual(["known"]);

    await edit(showId, { choice: "NEVER", reason: SECRET });
    const cleared = await edit(showId, { tapeKnown: false });
    expect(await db.showTapeWant.findUnique({ where: { showId }, select: { tapeKnown: true, choice: true } })).toEqual({ tapeKnown: false, choice: "NEVER" });
    expect((await undoAsAdmin(users.admin, cleared)).status).toBe("undone");
    expect(await db.showTapeWant.findUnique({ where: { showId }, select: { tapeKnown: true } })).toEqual({ tapeKnown: true });

    // Only the mark is left: clearing it deletes the entry, and Undo brings it back marked.
    const showId2 = await showWith("1972-04-06", 1972);
    await edit(showId2, { tapeKnown: true });
    const removal = await edit(showId2, { tapeKnown: false });
    expect(await stored(showId2)).toBeNull();
    expect((await undoAsAdmin(users.admin, removal)).status).toBe("undone");
    expect(await db.showTapeWant.findUnique({ where: { showId: showId2 }, select: { tapeKnown: true } })).toEqual({ tapeKnown: true });
  });

  it("saves nothing for a new entry that is Automatic with no note", async () => {
    const showId = await showWith("1972-04-05", 1972);
    const base = draftOfData(await load(showId));
    const work = setTapeWant(setTapeWant(base, { choice: "ALWAYS", reason: "Typed" }), { choice: "AUTOMATIC" });
    expect(buildChanges(base, work, [])).toEqual([]);
  });

  it("never shows the reason on the tapes page's reader", async () => {
    const showId = await showWith("1972-04-05", 1972);
    await edit(showId, { choice: "ALWAYS", reason: SECRET, note: "Invented public note." });
    for (const list of ["setlist", "dated"] as const) {
      const rows = await listTapesWanted(list, db);
      expect(rows.map((one) => one.note)).toEqual(["Invented public note."]);
      expect(JSON.stringify(rows)).not.toContain(SECRET);
    }
  });
});

describe("the tapes entry on the agent server", () => {
  async function apply(edits: Array<Record<string, unknown>>) {
    const preview = await previewChanges(users.agent.id,{ evidence: own, edits });
    if (!preview.token) throw new Error(`no token: ${JSON.stringify(preview)}`);
    const result = await applyChanges(users.agent.id,preview.token);
    if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
  }
  const tapeWantOf = async (showId: number) => ((await getRecord("Show", { id: showId })) as { tapeWant: { id: number; rev: number; choice: string; reason: string | null; note: string | null; tapeKnown: boolean } | null }).tapeWant;

  it("sets the choice, the reason and the note through preview and apply, and get_record on the show returns them", async () => {
    const showId = await showWith("1972-04-05", 1972);
    expect(await tapeWantOf(showId)).toBeNull();

    await apply([{ op: "create", type: "ShowTapeWant", fields: { showId, choice: "NEVER", reason: SECRET, note: "Invented note." } }]);
    const read = await tapeWantOf(showId);
    expect(read).toMatchObject({ choice: "NEVER", reason: SECRET, note: "Invented note.", rev: 1 });

    await apply([{ op: "update", type: "ShowTapeWant", id: read!.id, rev: read!.rev, fields: { choice: "ALWAYS", reason: "Partial tape known", note: null } }]);
    expect(await tapeWantOf(showId)).toMatchObject({ choice: "ALWAYS", reason: "Partial tape known", note: null, rev: 2 });
    // The editor reads the agent's entry as its own.
    expect(draftOfData(await load(showId)).tapeWants).toEqual([expect.objectContaining({ key: `tape-${read!.id}`, choice: "ALWAYS", reason: "Partial tape known", note: "" })]);

    await apply([{ op: "delete", type: "ShowTapeWant", id: read!.id, rev: 2 }]);
    expect(await tapeWantOf(showId)).toBeNull();
  });

  it("sets and clears \"tapeKnown\" through preview and apply; get_record and the editor read it (HSA-646)", async () => {
    const showId = await showWith("1972-04-05", 1972);
    await apply([{ op: "create", type: "ShowTapeWant", fields: { showId, tapeKnown: true } }]);
    const read = await tapeWantOf(showId);
    expect(read).toMatchObject({ choice: "AUTOMATIC", tapeKnown: true, rev: 1 });
    expect(draftOfData(await load(showId)).tapeWants).toEqual([expect.objectContaining({ tapeKnown: true })]);
    expect((await listTapesWanted("dated", db)).map((one) => one.section)).toEqual(["known"]);

    await apply([{ op: "update", type: "ShowTapeWant", id: read!.id, rev: 1, fields: { tapeKnown: false, note: "Invented note." } }]);
    expect(await tapeWantOf(showId)).toMatchObject({ tapeKnown: false, rev: 2 });
    expect((await listTapesWanted("dated", db)).map((one) => one.section)).toEqual(["list"]);
  });
});
