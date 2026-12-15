import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { appearancesOf, showsByBand, type Appearance, type LineupFact, type ShowFact } from "@/lib/people/appearances";
import { HUNTER_KEY, isHunterKey } from "@/lib/people/hunter";
import { allOf, visibleOrNoneSql, visibleSql, visibleWhere } from "@/lib/data/visibility";
import { showIndex } from "@/lib/data/order";
import { countedShowFacts, listedFrom, type ListedShows, type ShowRule, type ShowSpan } from "./shows";
import { countedShowWhere } from "./where";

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
 * Hunter's rule (data-model items 127 and 189): every show in `shows` is one Hunter played at, so
 * his appearances are all of them. The lineup rows in `found` keep their instruments. Each other
 * show is "member" of a Hunter band or of no band, else "guest". Any other person keeps `found`.
 * Pure: the public person page and the counts both apply it, so they agree.
 */
export function withHunterShows(person: { key: string }, found: Appearance[], shows: readonly ShowFact[]): Appearance[] {
  if (!isHunterKey(person.key)) return found;
  const have = new Set(found.map((row) => row.showId));
  const added = shows.flatMap((show): Appearance[] => {
    if (have.has(show.id)) return [];
    const member = show.bandId === null || show.isHunterBand;
    return [{ showId: show.id, role: member ? "member" : "guest", bandId: member ? show.bandId : null, instruments: [], sings: false, certainty: "CONFIRMED" }];
  });
  return [...found, ...added];
}

/** Hunter's person row, found by his key: only a public one with `counted`, any with `every`. One query. */
function hunterPerson(db: PrismaClient, rule: ShowRule): Promise<{ id: number; key: string } | null> {
  return db.person.findFirst({ where: { key: HUNTER_KEY, ...(rule === "counted" ? visibleWhere("person") : {}) }, select: { id: true, key: true } });
}

/** Hunter's rule on one person's appearances: the rows as they are, unless the person is Hunter. */
function withHunterRule(personId: number, hunter: { id: number; key: string } | null, found: Appearance[], shows: readonly ShowFact[]): Appearance[] {
  return hunter?.id === personId ? withHunterShows(hunter, found, shows) : found;
}

/**
 * A person's appearances: the shows where the lineup rules put the person on stage, as a member of
 * a band on the show's date or as a guest, and never at a show the person missed. Hunter is at every
 * show (`withHunterShows`). By default only the counted shows; with `every`, every show and entry
 * counts, public or not (the admin header's pill, HSA-437).
 */
export async function personAppearances(db: PrismaClient, personId: number, rule: ShowRule = "counted"): Promise<Appearance[]> {
  const [entries, shows, hunter] = await Promise.all([loadLineupFacts(db, personId, rule), countedShowFacts(db, rule), hunterPerson(db, rule)]);
  return withHunterRule(personId, hunter, appearancesOf(entries, showsByBand(shows), new Set(shows.map((show) => show.id))), shows);
}

/**
 * The shows of every person (HSA-435), on the same rules as `personAppearances`, in one pass for
 * the admin people list. With `every`, every entry and every show count, public or not.
 * A person with no lineup entry is absent, except Hunter.
 */
export async function personShowCounts(db: PrismaClient, rule: ShowRule = "counted"): Promise<Map<number, number>> {
  return new Map([...(await showsOfEveryone(db, rule))].map(([personId, showIds]) => [personId, showIds.length] as const));
}

/**
 * The shows of every person as the person's public page counts them (HSA-532: the admin people
 * list): the counted shows of `personAppearances`, and the years of the first and last of them
 * that have a year. A person with no lineup entry is absent, except Hunter. Three queries and the
 * show index.
 */
export async function personShowSpans(db: PrismaClient): Promise<Map<number, ShowSpan>> {
  const [showsOf, index] = await Promise.all([showsOfEveryone(db, "counted"), showIndex(db)]);
  return new Map([...showsOf].map(([personId, showIds]) => [personId, { shows: showIds.length, ...index.yearSpan(showIds) }] as const));
}

/** The shows of each person on the rules of `personAppearances`, in one pass: three queries. */
async function showsOfEveryone(db: PrismaClient, rule: ShowRule): Promise<Map<number, number[]>> {
  const [entries, shows, hunter] = await Promise.all([loadLineupFacts(db, null, rule), countedShowFacts(db, rule), hunterPerson(db, rule)]);
  const byBand = showsByBand(shows);
  const countedIds = new Set(shows.map((show) => show.id));
  const entriesOf = new Map<number, LineupFact[]>();
  // Hunter is at every show, with lineup entries or without.
  if (hunter) entriesOf.set(hunter.id, []);
  for (const entry of entries) entriesOf.set(entry.personId, [...(entriesOf.get(entry.personId) ?? []), entry]);
  return new Map(
    [...entriesOf].map(([personId, own]) => [personId, withHunterRule(personId, hunter, appearancesOf(own, byBand, countedIds), shows).map((one) => one.showId)] as const),
  );
}

/**
 * The shows a person taped (HSA-536: "Recorded N shows"): each show with a recording whose taper
 * is the person, once. Counted: a public recording by a public taper, at a counted show. Two queries.
 */
export async function taperShows(db: PrismaClient, personId: number): Promise<ListedShows> {
  const own = { taperId: personId };
  return listedFrom(
    db.recording.findMany({ where: own, distinct: ["showId"], select: { showId: true } }),
    db.recording.findMany({ where: allOf(own, visibleWhere("recording"), { taper: visibleWhere("person"), show: countedShowWhere() }), distinct: ["showId"], select: { showId: true } }),
  );
}

/**
 * The shows where the lineup rules put one person on stage (HSA-536): every show on the `every`
 * rule, and the ones `personAppearances` counts (the people list's Shows column).
 */
export async function lineupShows(db: PrismaClient, personId: number): Promise<ListedShows> {
  const [every, counted] = await Promise.all([personAppearances(db, personId, "every"), personAppearances(db, personId, "counted")]);
  return { ids: every.map((one) => one.showId), counted: new Set(counted.map((one) => one.showId)) };
}
