import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { NOTE_FLAG, publicMarkOf } from "@/lib/data/visibility/filters";
import { NOTE_SEARCH_MIN, type FoundNote } from "@/lib/records/record-panel";
import { describeTarget } from "./review-map";
import { JOIN, TARGET_SELECT } from "./review-queries";

/** The most notes one search returns: enough to find a note, not a list of them. */
export const NOTE_SEARCH_LIMIT = 10;

/** The most records one found note lists: a note on a great many records stays a short line. */
export const NOTE_ATTACHMENT_LIMIT = 20;

/** Escape `%`, `_` and `\` so `contains` reads them as plain text, not as LIKE wildcards. */
const likeText = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/**
 * "Attach a note from elsewhere" in the show editor's record panel (HSA-358): the stored notes
 * whose text holds the typed text, any case, newest first, at most `NOTE_SEARCH_LIMIT`. Each
 * comes with the records it is attached to now, by name (`describeTarget`; `showId` leaves the
 * page's own show date out). One query. The caller has already checked the sign-in.
 */
export async function findNotes(text: string, showId?: number, db: PrismaClient = getPrisma()): Promise<FoundNote[]> {
  const q = text.trim();
  if (q.length < NOTE_SEARCH_MIN) return [];
  const rows = await db.note.findMany({
    ...JOIN,
    where: { body: { contains: likeText(q), mode: "insensitive" } },
    orderBy: { id: "desc" },
    take: NOTE_SEARCH_LIMIT,
    select: { id: true, rev: true, body: true, ...NOTE_FLAG, attachments: { orderBy: { id: "asc" }, take: NOTE_ATTACHMENT_LIMIT, select: { entity: { select: TARGET_SELECT } } } },
  });
  return rows.map((row) => ({
    noteId: row.id,
    noteRev: row.rev,
    body: row.body,
    publicMark: publicMarkOf(row),
    attachedTo: row.attachments.map((a) => describeTarget(a.entity, showId).name),
  }));
}
