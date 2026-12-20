import type { PrismaClient } from "@/generated/prisma/client";
import { SHOW_BILL_SELECT } from "@/lib/data/bills";
import { ENTITY_FLAG, PUBLIC_NOTE, visibleWhere } from "@/lib/data/visibility";
import { JOIN, publicRead, SHOW_LINE } from "./selects";
import { SET_LINE } from "./show-queries";

/**
 * The queries behind a show card (HSA-251). Each function is one query. Every select is explicit
 * and lists public fields only. Which shows a list holds is the show list module's job
 * (`src/lib/data/shows/public-list.ts`).
 */

/**
 * What a show card needs from a show, in one query (HSA-385): the show line, the band, the public
 * bill, the show's first public note and whether it has a public recording. Public fields only;
 * never `legacyData`.
 */
/** What a show's line reads (`getShowLines`): its date, place, time, status, type and band. */
const LINE_SELECT = {
  ...SHOW_LINE,
  bandId: true,
  timeLabel: true,
  scheduledTime: true,
  scheduledTimeCertainty: true,
  status: true,
  statusCertainty: true,
  showType: { select: { name: true } },
  band: { select: { id: true, name: true, slug: true, isHunterBand: true, ...ENTITY_FLAG } },
} as const;

/** The shows' lines alone, in one query: a list of slim rows reads no bill, note or recording (HSA-626). */
export function loadLineShows(db: PrismaClient, ids: number[]) {
  return db.show.findMany({ ...publicRead("show", ids), select: LINE_SELECT });
}

export function loadCardShows(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...publicRead("show", ids),
    select: {
      ...LINE_SELECT,
      billedAs: true,
      bill: SHOW_BILL_SELECT,
      // One public recording, if any: the card's headphones mark (HSA-585).
      recordings: { where: visibleWhere("recording"), take: 1, select: { id: true } },
      // The first public note of the show itself, in the order the notes were attached.
      entity: { select: { notes: { where: { note: PUBLIC_NOTE }, orderBy: { id: "asc" }, take: 1, select: { note: { select: { body: true } } } } } },
    },
  });
}

/** The public sets of the shows, in order, with why a set's setlist is incomplete. */
export function loadCardSets(db: PrismaClient, showIds: number[]) {
  return db.set.findMany({
    ...JOIN,
    where: { showId: { in: showIds }, ...visibleWhere("set") },
    orderBy: [{ showId: "asc" }, { position: "asc" }],
    select: { id: true, showId: true, ...SET_LINE, incompleteReason: { select: { name: true } } },
  });
}

export type CardShowRow = Awaited<ReturnType<typeof loadCardShows>>[number];
export type LineShowRow = Awaited<ReturnType<typeof loadLineShows>>[number];
export type CardSetRow = Awaited<ReturnType<typeof loadCardSets>>[number];
