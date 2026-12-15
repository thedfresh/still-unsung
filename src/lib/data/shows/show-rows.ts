import type { PrismaClient } from "@/generated/prisma/client";
import { showTags, type ListedShows } from "@/lib/data/counting";
import { chosenPlaceName } from "@/lib/data/labels";
import { LATEST_PLACE_NAME } from "@/lib/data/shows/review-queries";
import { compareShows, showIndex, SHOW_ORDER_SELECT } from "@/lib/data/order";
import { shortDate, timeLetter } from "@/lib/data/wording";
import { adminHref } from "@/lib/record-links";
import { foundGroup, type CardRow, type FoundGroup } from "@/lib/records/list-card";

/**
 * The shows of a record's list card (HSA-536, HSA-537): each show as its date, its place and its
 * band, oldest first, with a tag on each show its group's count leaves out. A fixed number of
 * queries, whatever the count.
 */

export const SHOW_ROW_SELECT = {
  ...SHOW_ORDER_SELECT,
  dateAsWritten: true,
  timeLabel: true,
  placeId: true,
  placeNameId: true,
  placeName: { select: { name: true } },
  place: { select: LATEST_PLACE_NAME },
  band: { select: { name: true } },
} as const;

/** A show in a row: "1978-03-17 E", the name it uses for its place, and its band. */
export interface ShowLine {
  id: number;
  date: string;
  placeId: number | null;
  place: string;
  /** The band the show is billed as; null for none. */
  band: string | null;
}

/** The shows, by ID, each with its date, place and band, sorted in the one show order (private shows too). One query. */
export async function showLines(db: PrismaClient, ids: Iterable<number>): Promise<ShowLine[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await db.show.findMany({ where: { id: { in: unique } }, select: SHOW_ROW_SELECT });
  return rows.sort(compareShows).map((show) => {
    const letter = timeLetter(show.timeLabel);
    return {
      id: show.id,
      date: letter ? `${shortDate(show)} ${letter}` : shortDate(show),
      placeId: show.placeId,
      place: chosenPlaceName(show) ?? "Place not known",
      band: show.band?.name ?? null,
    };
  });
}

/** What a show row says in its second column: its place (a person's or band's card), or its band (a place's card). */
export type ShowDetail = (line: ShowLine) => string;

export const placeDetail: ShowDetail = (line) => line.place;

/** One row per show, oldest first: the date, the detail, a link to the show, and its tag when its group's count leaves it out. */
export function showRows(lines: readonly ShowLine[], key = "show", tags: ReadonlyMap<number, NonNullable<CardRow["tag"]>> = new Map(), detail: ShowDetail = placeDetail): CardRow[] {
  return lines.map((line) => {
    const tag = tags.get(line.id);
    return { key: `${key}-${line.id}`, label: line.date, detail: detail(line), href: adminHref("Show", line.id), ...(tag ? { tag } : {}) };
  });
}

/**
 * A group of shows, oldest first: every show listed, each one the count leaves out tagged; the
 * count and the years of the first and last are of the counted shows.
 */
export async function showGroup(db: PrismaClient, shows: ListedShows, key: string, detail: ShowDetail = placeDetail): Promise<FoundGroup> {
  const [lines, index, tags] = await Promise.all([showLines(db, shows.ids), showIndex(db), showTags(db, shows)]);
  return foundGroup(showRows(lines, key, tags, detail), shows.counted.size, index.yearSpan(shows.counted));
}
