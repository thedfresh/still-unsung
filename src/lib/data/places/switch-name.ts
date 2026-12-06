import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { saveAndApply, type SaveResult } from "@/lib/data/changes/admin-save";
import { buildActionEdits } from "@/lib/data/compound/actions";
import type { CurrentUser, Role } from "@/lib/roles";

/** The names of a place, oldest first, for the list that switches shows between them. */
export async function placeNameChoices(placeId: number, db: PrismaClient = getPrisma()): Promise<Array<{ id: number; label: string }>> {
  const names = await db.placeName.findMany({ where: { placeId }, orderBy: { position: "asc" }, select: { id: true, name: true } });
  return names.map((n) => ({ id: n.id, label: n.name }));
}

/**
 * Switch ticked shows to another name of their place, from the admin show list (HSA-245). The
 * edits come from the same builder as the MCP `switch_place_name` action, then one save through
 * the shared save: one change, one undo. A new name can change a show's address, so a save that
 * stops at a review is applied here: the list already told what it does.
 */
export function switchShowNames(input: { showIds: number[]; placeNameId: number; evidence: unknown }, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<SaveResult> {
  return saveAndApply(async () => ({ edits: await buildActionEdits({ action: "switch_place_name", showIds: input.showIds, placeNameId: input.placeNameId }), evidence: input.evidence }), getUser);
}
