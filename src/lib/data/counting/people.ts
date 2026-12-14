import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { appearancesOf, showsByBand, type Appearance, type LineupFact } from "@/lib/people/appearances";
import { HUNTER_KEY } from "@/lib/people/hunter";
import { visibleOrNoneSql, visibleSql } from "@/lib/data/visibility";
import { showIndex } from "@/lib/data/order";
import { countedShowFacts, type ShowRule, type ShowSpan } from "./shows";

/**
 * The counts of a person (HSA-265, HSA-292): appearances, on the counting rules ("sang at" is in the membership module). The lineup
 * rules themselves (member on the dates, guest, absent) are pure, in `src/lib/people/appearances.ts`.
 */

type LineupRaw = Omit<LineupFact, "instruments"> & { instruments: string[] | null };

/**
 * The public lineup entries of one person, or of everyone with `null`. An entry is public through
 * the visibility rule (its own flag and its show, set or segment), and with its person and its band.
 * A set or segment entry names the show of its set (`targetShowId`). One query, with the
 * instruments gathered in it. With `every`, private entries are read too (the admin list, HSA-435).
 */
export async function loadLineupFacts(db: PrismaClient, who: number | readonly number[] | null, rule: ShowRule = "counted"): Promise<LineupFact[]> {
  // `null` is everyone; a number or a list limits the read to those people.
  const personIds = who === null ? null : typeof who === "number" ? [who] : [...who];
  const rows = await db.$queryRaw<LineupRaw[]>(Prisma.sql`
    SELECT le.id, le."personId", le."bandId", le."showId", le."setId", le."segmentId", (p.key = ${HUNTER_KEY}) AS "isHunter",
      COALESCE(le."showId", s1."showId", s2."showId") AS "targetShowId",
      le."dateYear", le."dateMonth", le."dateDay", le."dateEndYear", le."dateEndMonth", le."dateEndDay",
      le.absent, le."memberOverride", le.sings, le.certainty::text AS certainty,
      array_agg(i."displayName" ORDER BY li.id) FILTER (WHERE i.id IS NOT NULL) AS instruments
    FROM lineup_entries le
    JOIN people p ON p.id = le."personId"
    LEFT JOIN sets s1 ON s1.id = le."setId"
    LEFT JOIN segments sg ON sg.id = le."segmentId"
    LEFT JOIN sets s2 ON s2.id = sg."setId"
    LEFT JOIN lineup_instruments li ON li."lineupEntryId" = le.id
    LEFT JOIN instruments i ON i.id = li."instrumentId"
    WHERE (${personIds}::int[] IS NULL OR le."personId" = ANY(${personIds}::int[]))
      AND ${rule === "counted" ? Prisma.sql`${visibleSql("lineupEntry", "le.id")} AND ${visibleSql("person", 'le."personId"')} AND ${visibleOrNoneSql("band", 'le."bandId"')}` : Prisma.sql`TRUE`}
    GROUP BY le.id, p.key, s1."showId", s2."showId"
    ORDER BY le.id`);
  return rows.map((row) => ({ ...row, instruments: row.instruments ?? [] }));
}

/**
 * A person's appearances: the shows where the lineup rules put the person on stage, as a member of
 * a band on the show's date or as a guest, and never at a show the person missed. By default only
 * the counted shows; with `every`, every show and entry counts, public or not (the admin header's pill, HSA-437).
 */
export async function personAppearances(db: PrismaClient, personId: number, rule: ShowRule = "counted"): Promise<Appearance[]> {
  const [entries, shows] = await Promise.all([loadLineupFacts(db, personId, rule), countedShowFacts(db, rule)]);
  return appearancesOf(entries, showsByBand(shows), new Set(shows.map((show) => show.id)));
}

/**
 * The shows of every person (HSA-435), on the same lineup rules as `personAppearances`, in one
 * pass for the admin people list. With `every`, every entry and every show count, public or not.
 * A person with no lineup entry is absent.
 */
export async function personShowCounts(db: PrismaClient, rule: ShowRule = "counted"): Promise<Map<number, number>> {
  return new Map([...(await showsOfEveryone(db, rule))].map(([personId, showIds]) => [personId, showIds.length] as const));
}

/**
 * The shows of every person as the person's public page counts them (HSA-532: the admin people
 * list): the counted shows of `personAppearances`, and the years of the first and last of them
 * that have a year. A person with no lineup entry is absent. Two queries and the show index.
 */
export async function personShowSpans(db: PrismaClient): Promise<Map<number, ShowSpan>> {
  const [showsOf, index] = await Promise.all([showsOfEveryone(db, "counted"), showIndex(db)]);
  return new Map([...showsOf].map(([personId, showIds]) => [personId, { shows: showIds.length, ...index.yearSpan(showIds) }] as const));
}

/** The shows of each person on the lineup rules, in one pass: two queries. */
async function showsOfEveryone(db: PrismaClient, rule: ShowRule): Promise<Map<number, number[]>> {
  const [entries, shows] = await Promise.all([loadLineupFacts(db, null, rule), countedShowFacts(db, rule)]);
  const byBand = showsByBand(shows);
  const countedIds = new Set(shows.map((show) => show.id));
  const entriesOf = new Map<number, LineupFact[]>();
  for (const entry of entries) entriesOf.set(entry.personId, [...(entriesOf.get(entry.personId) ?? []), entry]);
  return new Map([...entriesOf].map(([personId, own]) => [personId, appearancesOf(own, byBand, countedIds).map((one) => one.showId)] as const));
}

/**
 * The shows of one person on the lineup rules of `personAppearances`, with every show counted,
 * public or not (the `every` rule): the admin record header's pill (HSA-437). It agrees with
 * `personShowCounts(db, "every")`.
 */
export async function personShowCount(db: PrismaClient, personId: number): Promise<number> {
  return (await personAppearances(db, personId, "every")).length;
}
