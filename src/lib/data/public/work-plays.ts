import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG } from "@/lib/data/visibility";
import { DATE_PARTS, NAMED, publicRead } from "./selects";

/**
 * The reads around the counts of works. The counts themselves (times played, the song page's list,
 * gaps, debut, first heard) come from the counting module (`src/lib/data/counting/`); these
 * queries only name and link the shows and songs it returns.
 */

/** The date, time label, place and address of public shows, for a line that names and links a show. */
export function loadShowLabels(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...publicRead(ids),
    select: {
      id: true,
      slug: true,
      ...DATE_PARTS,
      timeLabel: true,
      placeCertainty: true,
      placeName: NAMED,
    },
  });
}

/** The title, address and flag of works: the songs next to a performance. A private work comes with its flag only. */
export function loadNeighbourWorks(db: PrismaClient, ids: number[]) {
  return db.work.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, slug: true, ...ENTITY_FLAG } });
}

export type ShowLabelRow = Awaited<ReturnType<typeof loadShowLabels>>[number];
export type NeighbourWorkRow = Awaited<ReturnType<typeof loadNeighbourWorks>>[number];
