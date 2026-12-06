import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { applyAdminPreview, saveAdminChanges, type SaveResult } from "@/lib/data/changes/admin-save";
import type { Tx } from "@/lib/data/changes/rows";
import { collectParts, rootKey, type Part } from "@/lib/data/compound/parts";
import { showDeleteName, showInUseRefusal } from "@/lib/data/compound/show-uses";
import { showOfWords } from "@/lib/data/labels/show-title";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { describeAttached } from "@/lib/shows/draft-moves";
import { recordDraftKey } from "@/lib/validation/drafts";

/**
 * Delete a show with everything that hangs from it, from the show editor (HSA-393). The review
 * reads `showDeletePlan`: what goes, by kind and count, in the words of a set's delete
 * (`describeAttached`), from the shared walk (`collectParts`), and rule 36's refusal. The save is
 * one `delete Show` with `withParts`, which the shared save expands (`expandEdits`) and checks
 * again, as it does for an agent. One changeset, so one undo brings it all back.
 */

/** What the show editor's delete review shows. */
export interface ShowDeletePlan {
  showId: number;
  /** The version the review read: the save refuses the delete when the show moved on. */
  rev: number;
  /** "the show of 1980-11-14, Test Band, Test Radio". */
  name: string;
  /** What goes with the show, for example "2 sets", "5 rows", in the order of the review. */
  goes: string[];
  /** The show's public address segment; the delete turns /shows/<slug> into a removed page. Null when it has none. */
  slug: string | null;
  /** Rule 36: why the show cannot be deleted now; null when it can. */
  refusal: string | null;
}

/**
 * What a show's delete takes, in the words of a set's delete. Records of one show can share a
 * note, so a show counts the notes that go (`Note`), once each, not their links to its records;
 * a note shared with a record outside the show stays and is not counted.
 */
function showPartsWords(parts: readonly Pick<Part, "type" | "id">[]): string[] {
  return describeAttached(parts.filter((p) => p.type !== "NoteAttachment").map((p) => (p.type === "Note" ? { ...p, type: "NoteAttachment" } : p)));
}

/** The review of a show's delete; null when the show does not exist. A fixed number of queries per level of the walk. */
export async function showDeletePlan(showId: number, db: PrismaClient = getPrisma()): Promise<ShowDeletePlan | null> {
  const tx = db as unknown as Tx;
  const show = await db.show.findUnique({ where: { id: showId }, select: { rev: true, slug: true } });
  const name = await showDeleteName(tx, showId);
  if (!show || name === null) return null;
  const parts = (await collectParts(tx, [{ type: "Show", id: showId }])).get(rootKey("Show", showId)) ?? [];
  const refusal = await showInUseRefusal(tx, showId, [{ type: "Show", id: showId }, ...parts]);
  return { showId, rev: show.rev, slug: show.slug, name, goes: showPartsWords(parts), refusal };
}

/** Delete the show with its parts, as one change. The editor's kept draft of the show goes too. */
export async function deleteShow(input: { showId: number; rev: number; evidence: unknown }, getUser?: (roles: readonly Role[]) => Promise<CurrentUser>): Promise<SaveResult> {
  const draft = { kind: "show" as const, key: recordDraftKey(input.showId) };
  try {
    const result = await saveAdminChanges({ edits: [{ op: "delete", type: "Show", id: input.showId, rev: input.rev, withParts: true }], evidence: input.evidence, draft }, getUser);
    // The delete turns the show's address into a removed page. The review already showed what goes, so apply it.
    if (result.status === "preview") return applyAdminPreview({ token: result.token, draft }, getUser);
    return result;
  } catch (err) {
    // A refusal (rule 36, or a record the walk cannot take) is words for the review, not an error page.
    if (err instanceof AppError && (err.code === "invalid_input" || err.code === "not_found")) return { status: "blocked", messages: [err.message] };
    throw err;
  }
}

/** The line the show list shows after a delete: what went, and whether an undo brought it back. */
export interface DeletedShowLine {
  changesetId: number;
  name: string;
  goes: string[];
  undone: boolean;
}

/** The model of a stored table name, for the items of a change. */
const typeOfTable = (table: string): string | null => Object.entries(MODEL.models).find(([, info]) => info.table === table)?.[0] ?? null;

/**
 * The show list's line after a show's delete (HSA-393), read from the change itself: the show by
 * its date, band and place as they were, and what went with it. Null when the change is not a
 * show's delete.
 */
export async function deletedShowLine(changesetId: number, db: PrismaClient = getPrisma()): Promise<DeletedShowLine | null> {
  const change = await db.changeset.findUnique({ where: { id: changesetId }, select: { status: true, items: { where: { action: "DELETE" }, orderBy: { position: "asc" }, select: { tableName: true, recordId: true, before: true } } } });
  if (!change || (change.status !== "APPLIED" && change.status !== "UNDONE")) return null;
  const showTable = MODEL.models.Show.table;
  const showItem = change.items.find((item) => item.tableName === showTable);
  if (!showItem || !showItem.before) return null;
  const before = showItem.before as { dateYear: number | null; dateMonth: number | null; dateDay: number | null; dateAsWritten: string | null; placeId: number | null; placeNameId: number | null; bandId: number | null };
  // The place, its names and the band stay when a show goes: the words read them as they are now.
  const [band, placeName, latest] = await Promise.all([
    before.bandId === null ? null : db.band.findUnique({ where: { id: before.bandId }, select: { name: true } }),
    before.placeNameId === null ? null : db.placeName.findUnique({ where: { id: before.placeNameId }, select: { name: true } }),
    before.placeId === null ? null : db.placeName.findFirst({ where: { placeId: before.placeId }, orderBy: { position: "desc" }, select: { name: true } }),
  ]);
  const name = showOfWords({ ...before, band, placeName, place: latest ? { names: [latest] } : null });
  const parts = change.items.filter((item) => item !== showItem).flatMap((item) => {
    const type = typeOfTable(item.tableName);
    return type ? [{ type, id: item.recordId }] : [];
  });
  return { changesetId, name, goes: showPartsWords(parts), undone: change.status === "UNDONE" };
}
