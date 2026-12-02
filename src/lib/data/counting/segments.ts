import type { PrismaClient } from "@/generated/prisma/client";

/**
 * The counting facts of single segments (HSA-279), on the view `segment_facts`: what the show
 * page, the show cards and the song page's neighbours need to know about each segment. They read
 * the facts here and never decide them again.
 */

export interface SegmentCount {
  /** The song number in the show. A continued part has the number of the song it continues. Null for none. */
  number: number | null;
  /** A later part of a song that already has its number (a reprise, a medley split). */
  continued: boolean;
  /** A public fragment or aborted segment of a song, in a set that counts: counted apart. */
  fragment: boolean;
  /** Of a fragment: the song was started and stopped (aborted), not only teased. */
  aborted: boolean;
  /** Talk: a spoken segment with no work, or of a work whose kind does not count (an interview). */
  talk: boolean;
  /** The delivery in force: the segment's own, else the work's default, else sung (item 101). */
  delivery: "SUNG" | "SUNG_A_CAPPELLA" | "PLAYED" | "SPOKEN" | "RECORDING_PLAYED";
}

/** A segment the view does not know (never the case for a real segment): no number, not talk. */
export const NOT_COUNTED: SegmentCount = { number: null, continued: false, fragment: false, aborted: false, talk: false, delivery: "SUNG" };

const FACT_SELECT = { id: true, songNumber: true, takesNumber: true, fragment: true, visible: true, extent: true, isTalk: true, delivery: true } as const;

/** The one place that reads a segment's facts: "continued" and "public fragment" are stated here only. */
function countOf(row: { songNumber: number | null; takesNumber: boolean; fragment: boolean; visible: boolean; extent: string; isTalk: boolean; delivery: SegmentCount["delivery"] }): SegmentCount {
  return {
    number: row.songNumber,
    continued: row.songNumber !== null && !row.takesNumber,
    fragment: row.fragment && row.visible,
    aborted: row.extent === "ABORTED",
    talk: row.isTalk,
    delivery: row.delivery,
  };
}

/** The counting facts of these segments, by segment ID. One query. */
export async function segmentCounts(db: PrismaClient, segmentIds: number[]): Promise<Map<number, SegmentCount>> {
  if (segmentIds.length === 0) return new Map();
  const rows = await db.segmentFact.findMany({ where: { id: { in: segmentIds } }, select: FACT_SELECT });
  return new Map(rows.map((row) => [row.id, countOf(row)]));
}

export interface SongsInShow {
  /** The counted songs: one per song, however it is split. */
  songs: number;
  /** The public fragments and aborted segments, in show order. */
  fragments: { segmentId: number; aborted: boolean }[];
}

/** The show's count, for the summary: the numbered songs, and the fragments apart. One query. */
export async function songsInShow(db: PrismaClient, showId: number): Promise<SongsInShow> {
  const rows = await db.segmentFact.findMany({
    where: { showId, OR: [{ songNumber: { not: null } }, { fragment: true }] },
    orderBy: [{ setPosition: "asc" }, { setId: "asc" }, { path: "asc" }, { id: "asc" }],
    select: FACT_SELECT,
  });
  const counts = rows.map((row) => ({ id: row.id, count: countOf(row) }));
  return {
    songs: counts.filter(({ count }) => count.number !== null && !count.continued).length,
    fragments: counts.filter(({ count }) => count.fragment).map(({ id, count }) => ({ segmentId: id, aborted: count.aborted })),
  };
}

export interface SongInOrder {
  id: number;
  showId: number;
  workId: number | null;
  /** A counted public segment: a song that can stand next to another. */
  counted: boolean;
}

/**
 * The counted public segments of the shows in reading order (set position, set, then tree path),
 * plus the segments in `alsoIds` wherever they stand (the segment of a fragment or quote row). The
 * song page finds the song before and after each row with it. One query.
 */
export function songsInOrder(db: PrismaClient, showIds: number[], alsoIds: number[] = []): Promise<SongInOrder[]> {
  if (showIds.length === 0) return Promise.resolve([]);
  return db.segmentFact
    .findMany({
      where: { showId: { in: showIds }, OR: [{ countedPublic: true }, { id: { in: alsoIds } }] },
      orderBy: [{ showId: "asc" }, { setPosition: "asc" }, { setId: "asc" }, { path: "asc" }, { id: "asc" }],
      select: { id: true, showId: true, workId: true, countedPublic: true },
    })
    .then((rows) => rows.map((row) => ({ id: row.id, showId: row.showId, workId: row.workId, counted: row.countedPublic })));
}
