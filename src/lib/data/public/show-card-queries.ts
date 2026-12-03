import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, visibleWhere } from "@/lib/data/visibility";
import { JOIN, publicRead, SHOW_LINE } from "./selects";
import { SET_LINE } from "./show-queries";

/**
 * The queries behind a show card (HSA-251). Each function is one query. Every select is explicit
 * and lists public fields only. Which shows a list holds is the show list module's job
 * (`src/lib/data/shows/public-list.ts`).
 */

/** What a show card needs from a show. Public fields only; never `legacyData`. */
export function loadCardShows(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...publicRead("show", ids),
    select: {
      ...SHOW_LINE,
      billedAs: true,
      timeLabel: true,
      scheduledTime: true,
      scheduledTimeCertainty: true,
      status: true,
      statusCertainty: true,
      band: { select: { name: true, slug: true, ...ENTITY_FLAG } },
    },
  });
}

/** The public sets of the shows, in order. */
export function loadCardSets(db: PrismaClient, showIds: number[]) {
  return db.set.findMany({
    ...JOIN,
    where: { showId: { in: showIds }, ...visibleWhere("set") },
    orderBy: [{ showId: "asc" }, { position: "asc" }],
    select: { id: true, showId: true, ...SET_LINE },
  });
}

export type CardShowRow = Awaited<ReturnType<typeof loadCardShows>>[number];
export type CardSetRow = Awaited<ReturnType<typeof loadCardSets>>[number];
