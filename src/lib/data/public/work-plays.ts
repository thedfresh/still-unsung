import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, visibleWhere } from "@/lib/data/visibility";
import { DATE_PARTS, NAMED, publicRead } from "./selects";

/**
 * The reads around a work's plays on the song list and the song page: the show labels and the
 * neighbouring songs. Which plays count, their gaps, debut and last play come from the counting
 * module (`src/lib/data/counting/`, HSA-292).
 */

/** The date, place and address of public shows, for a line that names and links a show. */
export function loadShowLabels(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...publicRead("show", ids),
    select: {
      id: true,
      slug: true,
      ...DATE_PARTS,
      placeCertainty: true,
      placeName: NAMED,
    },
  });
}

/**
 * The segments of public sets of the shows: their order and their works, for the song before and
 * after. A private segment comes with its flag only, so the order stays true and no content leaks.
 */
export function loadShowSegments(db: PrismaClient, showIds: number[]) {
  return db.segment.findMany({
    where: { set: { showId: { in: showIds }, ...visibleWhere("set") } },
    orderBy: [{ setId: "asc" }, { sortKey: "asc" }],
    select: {
      id: true,
      setId: true,
      parentId: true,
      sortKey: true,
      workId: true,
      joinsNext: true,
      ...ENTITY_FLAG,
      set: { select: { showId: true, position: true } },
      work: { select: { title: true, slug: true, ...ENTITY_FLAG } },
    },
  });
}

export type ShowLabelRow = Awaited<ReturnType<typeof loadShowLabels>>[number];
export type ShowSegmentRow = Awaited<ReturnType<typeof loadShowSegments>>[number];
