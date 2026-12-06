import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL, typeOfTable } from "@/lib/content-access";
import { applyAdminPreview, saveAdminChanges, type SaveResult } from "@/lib/data/changes/admin-save";
import type { Tx } from "@/lib/data/changes/rows";
import { collectParts, rootKey, type Part } from "@/lib/data/compound/parts";
import { showDeleteName, showInUseRefusal } from "@/lib/data/compound/show-uses";
import { showOfWords } from "@/lib/data/labels/show-title";
import { describeTarget } from "@/lib/data/shows/review-map";
import { TARGET_SELECT } from "@/lib/data/shows/review-queries";
import { notesStayWords } from "@/lib/data/wording/evidence";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { describeAttached } from "@/lib/shows/draft-moves";
import { recordDraftKey } from "@/lib/validation/drafts";

/**
 * Delete a show with everything that hangs from it, from the show editor (HSA-393). The review
 * reads `showDeletePlan`: what goes, by kind and count, in the words of a set's delete
 * (`describeAttached`, counting note attachments as a row's delete does), from the shared walk (`collectParts`), and rule 36's refusal. The save is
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
  /** Notes that lose only their link to the show, for example "1 note stays: it is also on …"; null when none. */
  stays: string | null;
  /** Rule 36: why the show cannot be deleted now; null when it can. */
  refusal: string | null;
}

/**
 * The notes of the show's records that stay. A show's delete takes each note attachment, as a
 * row's delete does, but a note that a record outside the show also carries keeps living there.
 * Each is named by where it is. A fixed number of queries.
 */
async function notesThatStay(tx: Tx, showId: number, parts: readonly Part[]): Promise<string | null> {
  const attachmentIds = parts.filter((p) => p.type === "NoteAttachment").map((p) => p.id);
  if (attachmentIds.length === 0) return null;
  const goneNotes = new Set(parts.filter((p) => p.type === "Note").map((p) => p.id));
  const attachments = await tx.noteAttachment.findMany({ where: { id: { in: attachmentIds } }, select: { noteId: true } });
  const staying = [...new Set(attachments.map((a) => a.noteId))].filter((id) => !goneNotes.has(id));
  if (staying.length === 0) return null;
  const others = await tx.noteAttachment.findMany({ where: { noteId: { in: staying }, id: { notIn: attachmentIds } }, orderBy: { id: "asc" }, select: { entity: { select: TARGET_SELECT } } });
  return notesStayWords(staying.length, [...new Set(others.map((o) => describeTarget(o.entity, showId).name))]);
}

/** The review of a show's delete; null when the show does not exist. A fixed number of queries per level of the walk. */
export async function showDeletePlan(showId: number, db: PrismaClient = getPrisma()): Promise<ShowDeletePlan | null> {
  const tx = db as unknown as Tx;
  const show = await db.show.findUnique({ where: { id: showId }, select: { rev: true, slug: true } });
  const name = await showDeleteName(tx, showId);
  if (!show || name === null) return null;
  const parts = (await collectParts(tx, [{ type: "Show", id: showId }])).get(rootKey("Show", showId)) ?? [];
  const refusal = await showInUseRefusal(tx, showId, [{ type: "Show", id: showId }, ...parts]);
  const stays = await notesThatStay(tx, showId, parts);
  return { showId, rev: show.rev, slug: show.slug, name, goes: describeAttached(parts), stays, refusal };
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
  return { changesetId, name, goes: describeAttached(parts), undone: change.status === "UNDONE" };
}
