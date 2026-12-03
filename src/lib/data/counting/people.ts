import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { appearancesOf, showsByBand, type Appearance, type LineupFact } from "@/lib/people/appearances";
import { visibleOrNoneSql, visibleSql } from "@/lib/data/visibility";
import { COUNTED_SEGMENT_SQL, countedShowFacts } from "./shows";

/**
 * The counts of a person (HSA-265): appearances and "sang at", on the counting views. The lineup
 * rules themselves (member on the dates, guest, absent) are pure, in `src/lib/people/appearances.ts`.
 */

type LineupRaw = Omit<LineupFact, "instruments"> & { instruments: string[] | null };

/**
 * The public lineup entries of one person, or of everyone with `null`. An entry is public through
 * the visibility rule (its own flag and its show, set or segment), and with its person and its band.
 * A set or segment entry names the show of its set (`targetShowId`). One query, with the
 * instruments gathered in it.
 */
export async function loadLineupFacts(db: PrismaClient, personId: number | null): Promise<LineupFact[]> {
  const rows = await db.$queryRaw<LineupRaw[]>(Prisma.sql`
    SELECT le.id, le."personId", le."bandId", le."showId",
      COALESCE(le."showId", s1."showId", s2."showId") AS "targetShowId",
      le."dateYear", le."dateMonth", le."dateDay", le."dateEndYear", le."dateEndMonth", le."dateEndDay",
      le.absent, le."memberOverride", le.sings, le.certainty::text AS certainty,
      array_agg(i."displayName" ORDER BY li.id) FILTER (WHERE i.id IS NOT NULL) AS instruments
    FROM lineup_entries le
    LEFT JOIN sets s1 ON s1.id = le."setId"
    LEFT JOIN segments sg ON sg.id = le."segmentId"
    LEFT JOIN sets s2 ON s2.id = sg."setId"
    LEFT JOIN lineup_instruments li ON li."lineupEntryId" = le.id
    LEFT JOIN instruments i ON i.id = li."instrumentId"
    WHERE (${personId}::int IS NULL OR le."personId" = ${personId}::int)
      AND ${visibleSql("lineupEntry", "le.id")} AND ${visibleSql("person", 'le."personId"')}
      AND ${visibleOrNoneSql("band", 'le."bandId"')}
    GROUP BY le.id, s1."showId", s2."showId"
    ORDER BY le.id`);
  return rows.map((row) => ({ ...row, instruments: row.instruments ?? [] }));
}

/**
 * A person's appearances: the counted shows where the lineup rules put the person on stage, as a
 * member of a band on the show's date or as a guest, and never at a show the person missed.
 */
export async function personAppearances(db: PrismaClient, personId: number): Promise<Appearance[]> {
  const [entries, shows] = await Promise.all([loadLineupFacts(db, personId), countedShowFacts(db)]);
  return appearancesOf(entries, showsByBand(shows), new Set(shows.map((show) => show.id)));
}

export interface SangAtRow {
  workId: number;
  /** The counted shows where the person sang the work. */
  shows: number;
  /** The parts sung, in lower case: "lead", "harmony", "backing". */
  roles: string[];
}

/**
 * Sang at: for each public work, the counted shows where the person has a public vocal entry on a
 * counted public segment of it. Once per show. A fragment, talk or a private segment is not singing
 * the song.
 */
export function sangAt(db: PrismaClient, personId: number): Promise<SangAtRow[]> {
  return db.$queryRaw<SangAtRow[]>(Prisma.sql`
    SELECT f."workId", count(DISTINCT f."showId")::int AS shows,
      array_agg(DISTINCT lower(ve.role::text) ORDER BY lower(ve.role::text)) AS roles
    FROM vocal_entries ve
    JOIN segment_facts f ON f.id = ve."segmentId"
    JOIN show_count_facts scf ON scf.id = f."showId"
    WHERE ve."personId" = ${personId}::int
      AND ${visibleSql("vocalEntry", "ve.id")} AND ${COUNTED_SEGMENT_SQL}
      AND f."workId" IS NOT NULL AND ${visibleSql("work", 'f."workId"')}
    GROUP BY f."workId"`);
}
