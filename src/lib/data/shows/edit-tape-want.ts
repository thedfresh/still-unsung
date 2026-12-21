import type { PrismaClient } from "@/generated/prisma/client";
import type { EditTapeWant } from "@/lib/shows/edit-types";
import type { TapeWantShowFacts } from "@/lib/shows/tapes-wanted";
import { showsWithRecording, showsWithSetlist } from "./public-list";

/**
 * HSA-628: the show editor's "Tapes we're looking for": the show's stored entry, private reason
 * too, and what the rule reads of the stored show (`isTapeWanted`), by the same reads as the tapes
 * page. Three queries.
 */
export async function readTapeWant(db: PrismaClient, showId: number, year: number | null): Promise<{ tapeWant: EditTapeWant | null; tapeWantFacts: TapeWantShowFacts }> {
  const [row, recorded, withSetlist] = await Promise.all([
    db.showTapeWant.findUnique({ where: { showId }, select: { id: true, rev: true, choice: true, reason: true, note: true } }),
    showsWithRecording(db, [showId]),
    showsWithSetlist(db, [showId]),
  ]);
  return {
    tapeWant: row,
    tapeWantFacts: { hasSetlist: withSetlist.has(showId), hasRecording: recorded.has(showId), hasYear: year !== null },
  };
}
