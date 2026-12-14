import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { visibleWhere } from "@/lib/data/visibility";
import { compareShows, SHOW_ORDER_SELECT, type ShowOrderKey } from "./show-order";

/** One visible show in the index: what the order reads, and what a list or a link needs at once. */
export interface IndexedShow extends ShowOrderKey {
  bandId: number | null;
  placeId: number | null;
  /** The event the show was part of, as billed (item 147); shows with the same name list each other. */
  eventName: string | null;
  /** How sure the scheduled time is: a page shows the time only when it is confirmed (item 95). */
  scheduledTimeCertainty: string;
  /** The show has a public page: it has a slug. The one place that decides it; lists and links read this flag. */
  hasPage: boolean;
  /** The place of the show in the index: 0 for the first show. Internal: never shown, never stored. */
  position: number;
}

/**
 * Every visible show in the one show order, from one query (HSA-291). Everything that needs the
 * place of a show in the order asks the index, so no query joins or sorts by it. A show is in the
 * index when the visibility rule makes it public; a private show is in no list, link or gap.
 */
export class ShowIndex {
  readonly shows: readonly IndexedShow[];
  private readonly byId: Map<number, IndexedShow>;

  constructor(shows: readonly IndexedShow[]) {
    this.shows = shows;
    this.byId = new Map(shows.map((show) => [show.id, show]));
  }

  /** The show, or undefined when it is not visible. */
  get(id: number): IndexedShow | undefined {
    return this.byId.get(id);
  }

  /** The place of the show in the order, or undefined when it is not visible. */
  positionOf(id: number): number | undefined {
    return this.byId.get(id)?.position;
  }

  /** The nearest visible show before this one that `accept`s, or null. Null too when this show is not visible. */
  previous(id: number, accept: (show: IndexedShow) => boolean = () => true): IndexedShow | null {
    return this.walk(id, -1, accept);
  }

  /** The nearest visible show after this one that `accept`s, or null. Null too when this show is not visible. */
  next(id: number, accept: (show: IndexedShow) => boolean = () => true): IndexedShow | null {
    return this.walk(id, 1, accept);
  }

  private walk(id: number, step: 1 | -1, accept: (show: IndexedShow) => boolean): IndexedShow | null {
    const at = this.positionOf(id);
    if (at === undefined) return null;
    for (let i = at + step; i >= 0 && i < this.shows.length; i += step) if (accept(this.shows[i])) return this.shows[i];
    return null;
  }

  /**
   * The years of the earliest and the latest of these shows that has a year, in the show order
   * (HSA-532: the First and Last columns of the admin lists). A show that is not visible, or has no
   * year, is skipped; null when none is left.
   */
  yearSpan(ids: Iterable<number>): { first: number | null; last: number | null } {
    let first: IndexedShow | null = null;
    let last: IndexedShow | null = null;
    for (const id of ids) {
      const show = this.byId.get(id);
      if (!show || show.dateYear === null) continue;
      if (first === null || show.position < first.position) first = show;
      if (last === null || show.position > last.position) last = show;
    }
    return { first: first?.dateYear ?? null, last: last?.dateYear ?? null };
  }

  /**
   * The rows in the show order (a new array). A row of a show that is not visible goes last, in
   * the order it came: the queries already leave those out.
   */
  sort<T>(rows: readonly T[], showId: (row: T) => number): T[] {
    const end = this.shows.length;
    return rows
      .map((row, at) => ({ row, at, place: this.positionOf(showId(row)) ?? end }))
      .sort((a, b) => a.place - b.place || a.at - b.at)
      .map((one) => one.row);
  }
}

async function readShowIndex(db: PrismaClient): Promise<ShowIndex> {
  const rows = await db.show.findMany({
    where: visibleWhere("show"),
    select: { ...SHOW_ORDER_SELECT, bandId: true, placeId: true, eventName: true, scheduledTimeCertainty: true },
  });
  return new ShowIndex(rows.sort(compareShows).map((row, position) => ({ ...row, hasPage: row.slug !== null, position })));
}

const perRequest = cache(readShowIndex);

/**
 * The show index for this request: the first call reads the shows, and every later call in the
 * same request gets the same index. Outside a request (a test, a script) each call reads again.
 */
export function showIndex(db: PrismaClient = getPrisma()): Promise<ShowIndex> {
  return perRequest(db);
}
