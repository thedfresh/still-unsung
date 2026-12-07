import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, visibleWhere } from "@/lib/data/visibility";
import { JOIN, loadShowLines, publicRead, SHOW_LINE } from "./selects";

/**
 * The reads around a work's plays on the song list and the song page: the show labels and the
 * neighbouring songs. Which plays count, their gaps, debut and last play come from the counting
 * module (`src/lib/data/counting/`, HSA-292).
 */

/** The date, place and address of public shows, for a line that names and links a show. */
export const loadShowLabels = loadShowLines;

/** A band's name, address and flag, for the song page's band column. */
const BAND_NAME = { select: { id: true, name: true, slug: true, isHunterBand: true, ...ENTITY_FLAG } } as const;

/** The shows of a song page's table: the show line, and the show's band (P10). One query. */
export function loadPerformanceShows(db: PrismaClient, ids: number[]) {
  return db.show.findMany({ ...publicRead("show", ids), select: { ...SHOW_LINE, band: BAND_NAME } });
}

/**
 * The segments of public sets of the shows: their order and their works, for the song before and
 * after, and each set's name and own band for the table. A private segment comes with its flag
 * only, so the order stays true and no content leaks.
 */
export function loadShowSegments(db: PrismaClient, showIds: number[]) {
  return db.segment.findMany({
    ...JOIN,
    where: { set: { showId: { in: showIds }, ...visibleWhere("set") } },
    orderBy: [{ setId: "asc" }, { sortKey: "asc" }],
    select: {
      id: true,
      setId: true,
      sortKey: true,
      workId: true,
      joinsNext: true,
      ...ENTITY_FLAG,
      set: { select: { showId: true, position: true, setType: { select: { name: true, displayName: true } }, band: BAND_NAME } },
      work: { select: { title: true, slug: true, ...ENTITY_FLAG } },
    },
  });
}

export type ShowLabelRow = Awaited<ReturnType<typeof loadShowLabels>>[number];
export type ShowSegmentRow = Awaited<ReturnType<typeof loadShowSegments>>[number];
