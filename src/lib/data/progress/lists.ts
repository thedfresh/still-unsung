import type { PrismaClient } from "@/generated/prisma/client";
import { playWhere } from "@/lib/data/counting";
import { allOf } from "@/lib/data/visibility";
import type { ProgressSegment, WordsProgress } from "./rules";
import { wordsDocumentableWhere } from "./where";

/**
 * "N of M" words documented for a page of a list: one query for the whole page, whatever its
 * length. Every ID asked for has an answer; a show or a work with nothing documentable is 0 of 0.
 */

/** Count the documentable segments in `rows`, and those with a passage covered, by their key (a show or a work). */
function tally(ids: readonly number[], rows: ReadonlyArray<{ key: number; covered: number }>): Map<number, WordsProgress> {
  const out = new Map<number, WordsProgress>(ids.map((id) => [id, { done: 0, of: 0 }]));
  for (const row of rows) {
    const progress = out.get(row.key);
    if (!progress) continue;
    progress.of += 1;
    if (row.covered > 0) progress.done += 1;
  }
  return out;
}

/** Each show's words documented: its documented segments of its documentable ones. One query. */
export async function showWordsProgress(db: PrismaClient, showIds: readonly number[]): Promise<Map<number, WordsProgress>> {
  if (showIds.length === 0) return new Map();
  const rows = await db.segment.findMany({
    where: allOf(wordsDocumentableWhere(), { set: { showId: { in: [...showIds] } } }),
    select: { set: { select: { showId: true } }, _count: { select: { portion: true } } },
  });
  return tally(showIds, rows.map((row) => ({ key: row.set.showId, covered: row._count.portion })));
}

/** Each work's words documented, over all its segments at every show. One query. */
export async function workWordsProgress(db: PrismaClient, workIds: readonly number[]): Promise<Map<number, WordsProgress>> {
  if (workIds.length === 0) return new Map();
  const rows = await db.segment.findMany({
    where: allOf(wordsDocumentableWhere(), { workId: { in: [...workIds] } }),
    select: { workId: true, _count: { select: { portion: true } } },
  });
  return tally(workIds, rows.map((row) => ({ key: row.workId ?? 0, covered: row._count.portion })));
}

/**
 * Segments as the pure rules read them (`ProgressSegment`), for a segment panel or a passage strip.
 * Two queries: the segments with their portion and versions, and which of them are plays.
 */
export async function progressSegments(db: PrismaClient, segmentIds: readonly number[]): Promise<Map<number, ProgressSegment>> {
  if (segmentIds.length === 0) return new Map();
  const ids = [...segmentIds];
  const passages = { select: { _count: { select: { passages: true } } } } as const;
  const [rows, plays] = await Promise.all([
    db.segment.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        portion: { orderBy: { position: "asc" }, select: { passageId: true, notHeard: true } },
        wordsVersion: passages,
        work: { select: { displayVersion: passages } },
      },
    }),
    db.segment.findMany({ where: allOf(playWhere(), { id: { in: ids } }), select: { id: true } }),
  ]);
  const playing = new Set(plays.map((row) => row.id));
  return new Map(
    rows.map((row) => {
      const version = row.wordsVersion ?? row.work?.displayVersion ?? null;
      return [row.id, { plays: playing.has(row.id), versionPassages: version?._count.passages ?? 0, portion: row.portion }];
    }),
  );
}
