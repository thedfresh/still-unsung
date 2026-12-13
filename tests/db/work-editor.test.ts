import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getSourceEditData } from "@/lib/data/sources/edit";
import { getWorkEditData } from "@/lib/data/works/edit";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { buildSourceEdits } from "@/lib/sources/source-edits";
import type { SourceDraft } from "@/lib/sources/edit-types";
import { buildWorkEdits } from "@/lib/works/work-edits";
import type { WorkDraft } from "@/lib/works/edit-types";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";

const db = getPrisma();
let admin: CurrentUser;
let workId: number;
let personId: number;

const asUser = (user: CurrentUser) => async (roles: readonly Role[]) => {
  if (!roles.includes(user.role)) throw new AppError("forbidden");
  return user;
};

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin } = await seedAdminSegment(db));
  const entity = await db.entity.create({ data: { kind: "WORK" } });
  workId = entity.id;
  await db.work.create({ data: { id: workId, title: "Ripple", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  const person = await db.entity.create({ data: { kind: "PERSON" } });
  personId = person.id;
  await db.person.create({ data: { id: personId, name: "Test Writer", key: "test-writer" } });
});
afterAll(async () => {
  await db.$disconnect();
});

/** Read the work as the editor does, change the draft, and save the edits the editor builds. */
async function saveDraft(change: (draft: WorkDraft) => void) {
  const data = await getWorkEditData(workId);
  if (!data) throw new Error("no work");
  const draft: WorkDraft = structuredClone(data.draft);
  change(draft);
  const built = buildWorkEdits(data.id, data.rev, data.draft, draft);
  expect(built.problems).toEqual([]);
  const result = await saveAdminChanges({ edits: built.edits, evidence: { ownKnowledge: true } }, asUser(admin));
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result.changesetId;
}

describe("the work editor", () => {
  it("saves every part of a work in one change, and reads it back the same", async () => {
    const roleId = (await db.creditRole.findFirstOrThrow()).id;
    const changeId = await saveDraft((draft) => {
      draft.fields.title = "Ripple (live)";
      draft.fields.pageText = "A song.";
      draft.fields.publicMark = false;
      draft.fields.date.year = "1970";
      draft.names = [
        { text: "Ripple, Live", mark: "shown" },
        { text: "Rippel", mark: "spelling" },
      ];
      draft.credits = [{ key: "c-new", id: null, rev: 1, removed: false, personId, personLabel: "Test Writer", roleId, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED" }];
      draft.singers = [{ key: "s-new", id: null, rev: 1, removed: false, personId, personLabel: "Test Writer" }];
      draft.notes = [{ key: "n-new", noteId: null, noteRev: 0, removed: false, attachmentId: null, body: "Check the tape.", publicMark: false, elsewhere: [] }];
    });
    const back = (await getWorkEditData(workId))!;
    expect(back.draft.fields).toMatchObject({ title: "Ripple (live)", pageText: "A song.", publicMark: false });
    expect(back.draft.fields.date.year).toBe("1970");
    expect(back.draft.names).toEqual([
      { text: "Ripple, Live", mark: "shown" },
      { text: "Rippel", mark: "spelling" },
    ]);
    expect(back.draft.credits).toHaveLength(1);
    expect(back.draft.singers).toHaveLength(1);
    expect(back.draft.notes[0].body).toBe("Check the tape.");
    expect(await db.changeset.count({ where: { id: changeId } })).toBe(1);
    expect(back.changes[0].changesetId).toBe(changeId);
  });

  it("loads and saves back a version credit and a passage credit unchanged", async () => {
    const roleId = (await db.creditRole.findFirstOrThrow()).id;
    const versionEntity = await db.entity.create({ data: { kind: "VERSION" } });
    await db.version.create({ data: { id: versionEntity.id, workId, versionOf: "TUNE", name: "Old tune" } });
    const passageEntity = await db.entity.create({ data: { kind: "PASSAGE" } });
    await db.passage.create({ data: { id: passageEntity.id, workId, label: "verse 2", role: "VERSE" } });
    const row = { id: null, rev: 1, removed: false, personId, personLabel: "Test Writer", roleId, kind: "AS_CREDITED", certainty: "CONFIRMED" };
    await saveDraft((draft) => {
      draft.credits = [
        { ...row, key: "c-version", versionId: versionEntity.id, passageId: null },
        { ...row, key: "c-passage", versionId: null, passageId: passageEntity.id },
      ];
    });
    const back = (await getWorkEditData(workId))!;
    expect(back.creditVersions).toEqual([{ id: versionEntity.id, label: "Old tune (tune)" }]);
    expect(back.creditPassages).toEqual([{ id: passageEntity.id, label: "verse 2" }]);
    expect(back.draft.credits.map((c) => [c.versionId, c.passageId])).toEqual([
      [versionEntity.id, null],
      [null, passageEntity.id],
    ]);
    expect(await db.credit.findMany({ select: { workId: true, versionId: true, passageId: true }, orderBy: { id: "asc" } })).toEqual([
      { workId: null, versionId: versionEntity.id, passageId: null },
      { workId: workId, versionId: null, passageId: passageEntity.id },
    ]);
    // Saved back unchanged: no edit at all.
    expect(buildWorkEdits(back.id, back.rev, back.draft, structuredClone(back.draft)).edits).toEqual([]);
    // Change the version credit to the whole work: an update.
    await saveDraft((draft) => {
      draft.credits[0].versionId = null;
    });
    expect((await getWorkEditData(workId))!.draft.credits.map((c) => [c.versionId, c.passageId])).toEqual([
      [null, null],
      [null, passageEntity.id],
    ]);
  });

  it("counts the shows that played the work for the header, each once, and a show that is not public too (HSA-472)", async () => {
    // The setup made one show with one set; two segments of the work go into that set.
    const setId = (await db.set.findFirstOrThrow()).id;
    const sibling = await db.entity.create({ data: { kind: "SEGMENT" } });
    await db.segment.create({ data: { id: sibling.id, setId, sortKey: "b", workId } });
    const second = await db.entity.create({ data: { kind: "SEGMENT" } });
    await db.segment.create({ data: { id: second.id, setId, sortKey: "c", workId } });
    expect((await getWorkEditData(workId))?.playedAtShows).toBe(1);
    // A second show that readers do not see still counts: the header counts every show.
    const hidden = await db.entity.create({ data: { kind: "SHOW", isPublic: false } });
    await db.show.create({ data: { id: hidden.id, dateYear: 1979, showTypeId: (await db.showType.findFirstOrThrow()).id } });
    const hiddenSet = await db.entity.create({ data: { kind: "SET" } });
    await db.set.create({ data: { id: hiddenSet.id, showId: hidden.id, position: 1, setTypeId: (await db.setType.findFirstOrThrow()).id } });
    const hiddenSegment = await db.entity.create({ data: { kind: "SEGMENT" } });
    await db.segment.create({ data: { id: hiddenSegment.id, setId: hiddenSet.id, sortKey: "a", workId } });
    expect((await getWorkEditData(workId))?.playedAtShows).toBe(2);
  });

  it("undoes the change as one", async () => {
    const changeId = await saveDraft((draft) => {
      draft.fields.title = "Changed";
      draft.fields.pageText = "Words.";
      draft.notes = [{ key: "n-new", noteId: null, noteRev: 0, removed: false, attachmentId: null, body: "A note.", publicMark: true, elsewhere: [] }];
    });
    const result = await undoAsAdmin(admin, changeId);
    expect(result.status).toBe("undone");
    const back = (await getWorkEditData(workId))!;
    expect(back.draft.fields).toMatchObject({ title: "Ripple", pageText: "" });
    expect(back.draft.notes).toEqual([]);
    expect(await db.note.count()).toBe(0);
  });

  it("undoes a change stored before page text joined the record state", async () => {
    const changeId = await saveDraft((draft) => {
      draft.fields.title = "Changed";
    });
    const items = await db.changesetItem.findMany({ where: { changesetId: changeId } });
    for (const item of items) {
      for (const side of ["before", "after"] as const) {
        const state = item[side] as Record<string, unknown> | null;
        if (state && "pageText" in state) {
          const rest = { ...state };
          delete rest.pageText;
          await db.changesetItem.update({ where: { id: item.id }, data: { [side]: rest } });
        }
      }
    }
    const result = await undoAsAdmin(admin, changeId);
    expect(result.status).toBe("undone");
    expect((await db.work.findUniqueOrThrow({ where: { id: workId } })).title).toBe("Ripple");
  });

  it("returns both versions when the work changed since the form opened", async () => {
    const data = (await getWorkEditData(workId))!;
    const draft: WorkDraft = structuredClone(data.draft);
    draft.fields.title = "Mine";
    const built = buildWorkEdits(data.id, data.rev, data.draft, draft);
    await saveDraft((d) => {
      d.fields.title = "Theirs";
    });
    const result = await saveAdminChanges({ edits: built.edits, evidence: { ownKnowledge: true } }, asUser(admin));
    expect(result.status).toBe("conflict");
    expect((await db.work.findUniqueOrThrow({ where: { id: workId } })).title).toBe("Theirs");
  });

  it("makes a new band of Written for and a new place of Place written in the same change, and one undo takes them away (HSA-515)", async () => {
    const changeId = await saveDraft((draft) => {
      draft.fields.writtenForBandId = -1;
      draft.fields.writtenForBandLabel = "Invented Band";
      draft.fields.placeWrittenId = -1;
      draft.fields.placeWrittenLabel = "Invented Town";
    });
    const work = await db.work.findUniqueOrThrow({ where: { id: workId }, include: { writtenForBand: true, placeWritten: { include: { names: true } } } });
    expect(work.writtenForBand?.name).toBe("Invented Band");
    expect(work.placeWritten?.names.map((n) => n.name)).toEqual(["Invented Town"]);
    const back = (await getWorkEditData(workId))!;
    expect(back.draft.fields).toMatchObject({ writtenForBandLabel: "Invented Band", placeWrittenId: work.placeWrittenId });
    expect(back.changes[0].changesetId).toBe(changeId);
    expect(await db.changeset.count()).toBe(1);

    expect((await undoAsAdmin(admin, changeId)).status).toBe("undone");
    expect(await db.band.count({ where: { name: "Invented Band" } })).toBe(0);
    expect(await db.placeName.count({ where: { name: "Invented Town" } })).toBe(0);
  });

  it("makes no band and no place when the fields are cleared before the save (HSA-515)", async () => {
    const [bands, places] = [await db.band.count(), await db.place.count()];
    await saveDraft((draft) => {
      draft.fields.writtenForBandId = -1;
      draft.fields.writtenForBandLabel = "Invented Band";
      draft.fields.placeWrittenId = -1;
      draft.fields.placeWrittenLabel = "Invented Town";
      Object.assign(draft.fields, { writtenForBandId: null, writtenForBandLabel: "", placeWrittenId: null, placeWrittenLabel: "", title: "Ripple again" });
    });
    expect([await db.band.count(), await db.place.count()]).toEqual([bands, places]);
  });
});

describe("the work editor's Appears on", () => {
  async function makeSource(title: string, key: string, dateYear: number | null) {
    const id = (await db.entity.create({ data: { kind: "SOURCE" } })).id;
    await db.source.create({ data: { id, key, title, dateYear } });
    return id;
  }

  it("adds, edits and removes a link from the song side; the source's Contents shows the same row, and the reverse", async () => {
    const later = await makeSource("Invented Album B", "invented-b", 1980);
    const earlier = await makeSource("Invented Album A", "invented-a", 1975);
    const undated = await makeSource("Invented Book", "invented-book", null);
    const pick = (draft: WorkDraft, sourceId: number, place: string, key: string) => draft.appearances.push({ key, id: null, rev: 1, removed: false, sourceId, sourceLabel: "", sourceKind: "", versionId: null, place });

    await saveDraft((d) => {
      pick(d, undated, "p. 9", "a-1");
      pick(d, later, "Track 2", "a-2");
      pick(d, earlier, "Track 5", "a-3");
    });
    // By the source's date, a source with no date last.
    let back = (await getWorkEditData(workId))!;
    expect(back.draft.appearances.map((a) => [a.sourceLabel, a.place])).toEqual([["Invented Album A", "Track 5"], ["Invented Album B", "Track 2"], ["Invented Book", "p. 9"]]);

    // The source's Contents shows the same row.
    expect(await db.sourceWork.count({ where: { workId } })).toBe(3);
    let source = (await getSourceEditData(earlier))!;
    expect(source.draft.contents.map((c) => [c.workId, c.place])).toEqual([[workId, "Track 5"]]);
    const rowId = source.draft.contents[0].id;

    // An edit from the source's side shows on the song's side, on the same row.
    const sourceDraft: SourceDraft = structuredClone(source.draft);
    sourceDraft.contents[0].place = "Track 6";
    sourceDraft.contents[0].position = "6";
    const built = buildSourceEdits(earlier, source.rev, source.linked, source.draft, sourceDraft);
    expect((await saveAdminChanges({ edits: built.edits, evidence: { ownKnowledge: true } }, asUser(admin))).status).toBe("saved");
    back = (await getWorkEditData(workId))!;
    expect(back.draft.appearances[0]).toMatchObject({ id: rowId, place: "Track 6" });

    // An edit from the song's side keeps the order the source gave.
    await saveDraft((d) => {
      d.appearances[0].place = "Track 7";
    });
    const row = await db.sourceWork.findUniqueOrThrow({ where: { id: rowId as number } });
    expect(row).toMatchObject({ place: "Track 7", position: 6, sourceId: earlier, workId });
    source = (await getSourceEditData(earlier))!;
    expect(source.draft.contents[0]).toMatchObject({ id: rowId, place: "Track 7" });

    // Remove from the song's side: the source's Contents loses it, and one undo brings it back.
    const removeId = await saveDraft((d) => {
      d.appearances[0].removed = true;
    });
    expect(await db.sourceWork.count({ where: { workId } })).toBe(2);
    expect((await getSourceEditData(earlier))!.draft.contents).toEqual([]);
    expect((await undoAsAdmin(admin, removeId)).status).toBe("undone");
    expect(await db.sourceWork.count({ where: { workId } })).toBe(3);
  });
});
