import type { PrismaClient } from "@/generated/prisma/client";
import type { EditTapeWant } from "@/lib/shows/edit-types";
import type { TapeWantShowFacts } from "@/lib/shows/tapes-wanted";
import { tapeSongCounts } from "@/lib/data/public/tapes-wanted";
import { showsWithRecording } from "./public-list";

/**
 * HSA-628: the show editor's tapes entry: the show's stored entry, private reason too, and what
 * the rule reads of the stored show (`tapeViewsOf`), by the same reads as the tapes page. A fixed
 * number of queries.
 */
export async function readTapeWant(db: PrismaClient, showId: number): Promise<{ tapeWant: EditTapeWant | null; tapeWantFacts: TapeWantShowFacts }> {
  const [row, recorded, songs] = await Promise.all([
    db.showTapeWant.findUnique({ where: { showId }, select: { id: true, rev: true, choice: true, reason: true, note: true, tapeKnown: true } }),
    showsWithRecording(db, [showId]),
    tapeSongCounts(db, [showId]),
  ]);
  return {
    tapeWant: row,
    tapeWantFacts: { hasSongs: (songs.get(showId) ?? 0) > 0, hasRecording: recorded.has(showId) },
  };
}
