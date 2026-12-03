import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { pathFor } from "@/lib/data/addresses/paths";
import { uncountedShowFacts } from "@/lib/data/counting";
import { showDateLine } from "@/lib/data/labels";
import { showOrderSql, withinDatesSql } from "@/lib/data/order";
import type { PublicCertainty } from "@/lib/data/public/show-types";
import { visibleSql } from "@/lib/data/visibility";
import { showNotice } from "@/lib/data/wording";
import { endKey, startKey, type PartialDateParts } from "@/lib/order/date-range";
import type { DateRangeParts } from "@/lib/people/appearances";

/** One public show in the results: a line of words, its link and, when it does not count, why. */
export interface ShowResult {
  id: number;
  label: string;
  href: string | null;
  band: string | null;
  /** Set for a canceled, spurious or Hunter-absent show (item 149). Null for a show that counts. */
  notice: string | null;
  /** The event the show was found through, when it was found by an event name. */
  eventId: number | null;
}

/** The most shows one results page lists. */
export const SHOW_LIMIT = 100;

interface ShowRow extends DateRangeParts {
  id: number;
  slug: string | null;
  dateAsWritten: string | null;
  dateCertainty: string;
  placeCertainty: PublicCertainty;
  placeName: string | null;
  band: string | null;
  eventId: number | null;
}

/** What picks the shows: a date (the shows whose whole known date lies inside it) or events (their member shows). */
export type ShowPick = { date: PartialDateParts } | { eventIds: number[] };

/**
 * Public shows for a pick, in the show order (grouped by event for events). Every public show is
 * here, whether it counts or not: the browsing lists leave some out and search is how a reader
 * finds them (item 149). Two queries: the rows, then the reason for each show that does not count.
 */
export async function showResults(db: PrismaClient, pick: ShowPick): Promise<ShowResult[]> {
  const byEvent = "eventIds" in pick;
  if (byEvent && pick.eventIds.length === 0) return [];
  const join = byEvent
    ? Prisma.sql`JOIN show_group_members m ON m."showId" = s.id AND m."showGroupId" IN (${Prisma.join(pick.eventIds)}) AND ${visibleSql("showGroupMember", "m.id")}`
    : Prisma.empty;
  const where = byEvent ? Prisma.sql`TRUE` : withinDatesSql("s", startKey(pick.date), endKey(pick.date));
  const rows = await db.$queryRaw<ShowRow[]>(Prisma.sql`
    SELECT s.id, s.slug, s."dateYear", s."dateMonth", s."dateDay", s."dateEndYear", s."dateEndMonth", s."dateEndDay",
      s."dateAsWritten", s."dateCertainty", s."placeCertainty", pn.name AS "placeName", b.name AS band,
      ${byEvent ? Prisma.sql`m."showGroupId"` : Prisma.sql`NULL::int`} AS "eventId"
    FROM shows s
    ${join}
    LEFT JOIN place_names pn ON pn.id = s."placeNameId" AND ${visibleSql("placeName", "pn.id")}
    LEFT JOIN bands b ON b.id = s."bandId" AND ${visibleSql("band", "b.id")}
    WHERE ${visibleSql("show", "s.id")} AND ${where}
    ORDER BY ${byEvent ? Prisma.sql`m."showGroupId", ` : Prisma.empty}${showOrderSql("s")}
    LIMIT ${SHOW_LIMIT}`);
  const notices = await uncountedShowFacts(db, [...new Set(rows.map((row) => row.id))]);
  return rows.map((row) => {
    const facts = notices.get(row.id);
    return {
      id: row.id,
      label: showDateLine({ date: row, placeName: row.placeName, placeCertainty: row.placeCertainty }),
      href: pathFor("Show", row.slug),
      band: row.band,
      notice: facts ? showNotice(facts) : null,
      eventId: row.eventId === null ? null : Number(row.eventId),
    };
  });
}
