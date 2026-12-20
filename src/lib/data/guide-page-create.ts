import { saveAdminChanges, type SaveResult } from "@/lib/data/changes/admin-save";
import { getPrisma } from "@/lib/db";
import { newGuidePageEdits, readNewGuidePage, type NewGuidePageInput } from "@/lib/guide-pages/edits";
import type { CurrentUser, Role } from "@/lib/roles";

/** A new guide page carries its ID, so the form can open its editor. */
export type NewGuidePageResult = Exclude<SaveResult, { status: "saved" }> | (Extract<SaveResult, { status: "saved" }> & { recordId: number });

/**
 * Make a new guide page from the admin list (HSA-629): its title and address name, through the
 * shared admin save, so the change log and Undo cover it. The address name must be free. Apart
 * from `guide-pages.ts`, so the public reads do not load the admin save.
 */
export async function createGuidePage(input: NewGuidePageInput, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<NewGuidePageResult> {
  const read = readNewGuidePage(input.title, input.slug);
  if (!read.ok) return { status: "blocked", messages: [read.error] };
  const prisma = getPrisma();
  if (await prisma.guidePage.findUnique({ where: { slug: read.slug }, select: { id: true } })) {
    return { status: "blocked", messages: [`Another guide page has the address name ${read.slug}.`] };
  }
  const result = await saveAdminChanges({ edits: newGuidePageEdits(read.title, read.slug), evidence: input.evidence }, getUser);
  // A new page changes no stored address, so the save never stops at a review: a preview here is a bug.
  if (result.status === "preview") throw new Error("A new guide page's save stopped at a review; nothing was saved.");
  if (result.status !== "saved") return result;
  const item = await prisma.changesetItem.findFirstOrThrow({
    where: { changesetId: result.changesetId, tableName: "guide_pages", action: "CREATE" },
    select: { recordId: true },
  });
  return { ...result, recordId: item.recordId };
}
