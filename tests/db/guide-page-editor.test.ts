import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedImportRulesPage, seedLists } from "../../prisma/seed/index.ts";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { applyChanges } from "@/lib/data/changes/apply";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { listDrafts, saveDraft } from "@/lib/data/drafts";
import { createGuidePage } from "@/lib/data/guide-page-create";
import { getGuidePageEditData, getImportRules, getPublicGuidePage, listGuidePagesForAdmin } from "@/lib/data/guide-pages";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { draftHref, draftTitle } from "@/lib/draft-links";
import { AppError } from "@/lib/errors";
import { buildGuidePageEdits, type GuidePageDraft } from "@/lib/guide-pages/edits";
import { IMPORT_RULES_SLUG } from "@/lib/import-rules";
import type { CurrentUser, Role } from "@/lib/roles";
import { resetDatabase } from "../support/reset-database";

// HSA-629: the admin guide page editor saves through the shared save, so one save is one
// changeset with Undo, the backlinks follow the text, and the public reads show the new text.
const db = getPrisma();
let admin: CurrentUser;
let workId: number;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
const evidence = { ownKnowledge: true };

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  await seedImportRulesPage(db, "Invented rules.");
  const user = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: user.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session" };
  workId = (await db.entity.create({ data: { kind: "WORK" } })).id;
  await db.work.create({ data: { id: workId, title: "Invented Tune", workKindId: (await db.workKind.findFirstOrThrow()).id } });
});
afterAll(async () => {
  await db.$disconnect();
});

/** Save the editor's draft as the form does: the edits from the stored page and the changed draft. A review is applied. */
async function saveEditor(id: number, change: (draft: GuidePageDraft) => GuidePageDraft): Promise<number> {
  const data = await getGuidePageEditData(id);
  if (!data) throw new Error("no page");
  const built = buildGuidePageEdits(data, data.rev, data.draft, change(data.draft));
  expect(built.problems).toEqual([]);
  const result = await saveAdminChanges({ edits: built.edits, evidence, draft: { kind: "guide", key: String(id) } }, asAdmin);
  if (result.status === "preview") {
    const applied = await applyChanges(admin, result.token);
    if (!applied.ok) throw new Error("apply failed");
    return applied.changesetId;
  }
  if (result.status !== "saved") throw new Error(`save failed: ${JSON.stringify(result)}`);
  return result.changesetId;
}

async function newPage(title: string, slug: string): Promise<number> {
  const made = await createGuidePage({ title, slug, evidence }, asAdmin);
  if (made.status !== "saved") throw new Error(`create failed: ${JSON.stringify(made)}`);
  return made.recordId;
}

describe("the guide page editor (HSA-629)", () => {
  it("makes a new page, not public, and refuses a taken address name", async () => {
    const id = await newPage("Tapes we're looking for", "tapes-wanted");
    const rows = await listGuidePagesForAdmin();
    expect(rows.map((row) => [row.slug, row.shown]).sort()).toEqual([
      [IMPORT_RULES_SLUG, false],
      ["tapes-wanted", false],
    ]);
    expect((await getGuidePageEditData(id))?.draft).toEqual({ title: "Tapes we're looking for", body: "", publicMark: false });
    const again = await createGuidePage({ title: "Other", slug: "tapes-wanted", evidence }, asAdmin);
    expect(again).toEqual({ status: "blocked", messages: ["Another guide page has the address name tapes-wanted."] });
  });

  it("saves the title and text as one changeset, writes the backlinks, shows the text on About, and Undo restores it", async () => {
    const id = await newPage("About", "about");
    expect(await getPublicGuidePage("about")).toBeNull();
    const before = await db.changeset.count();
    const changesetId = await saveEditor(id, () => ({ title: "About the archive", body: "We play [[song:Invented Tune]].", publicMark: true }));
    expect(await db.changeset.count()).toBe(before + 1);
    expect((await db.changesetItem.findMany({ where: { changesetId, tableName: "guide_pages" } })).length).toBe(1);
    expect(await db.backlink.findMany({ where: { fromGuidePageId: id }, select: { toEntityId: true } })).toEqual([{ toEntityId: workId }]);
    // The public read path of About (`GuidePage slug="about"`) gives the new text at once.
    expect(await getPublicGuidePage("about")).toMatchObject({ title: "About the archive", body: "We play [[song:Invented Tune]]." });

    expect(await undoAsAdmin(admin, changesetId)).toMatchObject({ status: "undone" });
    expect((await getGuidePageEditData(id))?.draft).toEqual({ title: "About", body: "", publicMark: false });
    expect(await db.backlink.count({ where: { fromGuidePageId: id } })).toBe(0);
    expect(await getPublicGuidePage("about")).toBeNull();
  });

  it("edits the import rules page, which stays private; get_import_rules returns the new text", async () => {
    const rules = await db.guidePage.findUniqueOrThrow({ where: { slug: IMPORT_RULES_SLUG } });
    const data = await getGuidePageEditData(rules.id);
    expect(data).toMatchObject({ rulesPage: true, publicHref: null });
    await saveEditor(rules.id, (draft) => ({ ...draft, body: "Edited rules.", publicMark: true }));
    expect(await getImportRules()).toMatchObject({ body: "Edited rules.", rev: rules.rev + 1 });
    expect(await getPublicGuidePage(IMPORT_RULES_SLUG)).toBeNull();
  });

  it("names a kept draft by the page's title on the Drafts tab", async () => {
    const id = await newPage("Credits", "credits");
    await saveDraft(admin, { kind: "guide", key: String(id) }, { v: 2 });
    const [line] = await listDrafts(admin);
    expect(draftTitle(line.kind, line.key, line.name)).toBe("Guide page Credits");
    expect(draftHref(line.kind, line.key)).toBe(`/admin/guide-pages/${id}`);
  });
});
