import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getWorkEditData } from "@/lib/data/works/edit";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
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
      draft.credits = [{ key: "c-new", id: null, rev: 1, removed: false, personId, personLabel: "Test Writer", roleId, kind: "AS_CREDITED", certainty: "CONFIRMED" }];
      draft.singers = [{ key: "s-new", id: null, rev: 1, removed: false, personId, personLabel: "Test Writer" }];
      draft.notes = [{ key: "n-new", id: null, rev: 1, removed: false, attachmentId: null, body: "Check the tape.", publicMark: false, alsoAttachedTo: 0 }];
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

  it("undoes the change as one", async () => {
    const changeId = await saveDraft((draft) => {
      draft.fields.title = "Changed";
      draft.fields.pageText = "Words.";
      draft.notes = [{ key: "n-new", id: null, rev: 1, removed: false, attachmentId: null, body: "A note.", publicMark: true, alsoAttachedTo: 0 }];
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
});
