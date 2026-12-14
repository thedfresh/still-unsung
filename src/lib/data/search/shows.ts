import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { pathFor } from "@/lib/data/addresses/paths";
import { uncountedShowFacts } from "@/lib/data/counting";
import { showDateLine } from "@/lib/data/labels";
import { showOrderSql, withinDatesSql } from "@/lib/data/order";
import type { PublicCertainty } from "@/lib/data/public/show-types";
import { visibleSql, type Viewer } from "@/lib/data/visibility";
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
  /** The event name the show was found through, when it was found by an event name. */
  eventName: string | null;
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
  eventName: string | null;
}

/** What picks the shows: a date (the shows whose whole known date lies inside it) or event names (the shows that hold them). */
export type ShowPick = { date: PartialDateParts } | { eventNames: string[] };

/** Who reads the results, and the most rows. The default is the public; the admin search sees every show (HSA-526). */
export interface ShowReading {
  viewer?: Viewer;
  limit?: number;
}

/**
 * Public shows for a pick, in the show order (grouped by event for events). Every public show is
 * here, whether it counts or not: the browsing lists leave some out and search is how a reader
 * finds them (item 149). Two queries: the rows, then the reason for each show that does not count.
 */
export async function showResults(db: PrismaClient, pick: ShowPick, { viewer = "public", limit = SHOW_LIMIT }: ShowReading = {}): Promise<ShowResult[]> {
  const byEvent = "eventNames" in pick;
  if (byEvent && pick.eventNames.length === 0) return [];
  const where = byEvent ? Prisma.sql`s."eventName" IN (${Prisma.join(pick.eventNames)})` : withinDatesSql("s", startKey(pick.date), endKey(pick.date));
  const rows = await db.$queryRaw<ShowRow[]>(Prisma.sql`
    SELECT s.id, s.slug, s."dateYear", s."dateMonth", s."dateDay", s."dateEndYear", s."dateEndMonth", s."dateEndDay",
      s."dateAsWritten", s."dateCertainty", s."placeCertainty", pn.name AS "placeName", b.name AS band,
      ${byEvent ? Prisma.sql`s."eventName"` : Prisma.sql`NULL::text`} AS "eventName"
    FROM shows s
    LEFT JOIN place_names pn ON pn.id = s."placeNameId" AND ${visibleSql("placeName", "pn.id", viewer)}
    LEFT JOIN bands b ON b.id = s."bandId" AND ${visibleSql("band", "b.id", viewer)}
    WHERE ${visibleSql("show", "s.id", viewer)} AND ${where}
    ORDER BY ${byEvent ? Prisma.sql`s."eventName", ` : Prisma.empty}${showOrderSql("s")}
    LIMIT ${limit}`);
  const notices = await uncountedShowFacts(db, [...new Set(rows.map((row) => row.id))]);
  return rows.map((row) => {
    const facts = notices.get(row.id);
    return {
      id: row.id,
      label: showDateLine({ date: row, placeName: row.placeName, placeCertainty: row.placeCertainty }),
      href: pathFor("Show", row.slug),
      band: row.band,
      notice: facts ? showNotice(facts) : null,
      eventName: row.eventName,
    };
  });
}
