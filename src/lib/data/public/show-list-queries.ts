import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { FOLD_FROM, FOLD_TO } from "@/lib/fold-name";
import type { ShowFact } from "@/lib/people/appearances";
import { ENTITY_FLAG, PUBLIC_ENTITY } from "./visibility";

/**
 * The queries behind the public show list (HSA-251). Each function is one query. Every select is
 * explicit and lists public fields only.
 *
 * The list holds the public shows with a page. By default only the shows that count (the rule of
 * the place and band pages, item 80): not spurious or canceled, and not of a show type that stays
 * out of the stats. `all` adds the others. Filters combine with "and".
 */
const JOIN = { relationLoadStrategy: "join" } as const;

/** The filters of the list, resolved to keys and IDs. `null` means "no filter". */
export interface ShowListFilter {
  all: boolean;
  /** The first and the last date key a show's whole date must lie between (`period.ts`). */
  fromKey: number | null;
  toKey: number | null;
  onMonth: number | null;
  onDay: number | null;
  /** Shows at these places and every place inside them. */
  placeIds: number[] | null;
  /** Shows with a counted play of one of these works. */
  workIds: number[] | null;
  /** Shows of these bands (show or set), or with these people, from `appearancesOf`. */
  who: { bandIds: number[]; showIds: number[] } | null;
  /** The chosen band chips: shows of these bands, or of any band he sat in with. */
  chips: { bandIds: number[]; satIn: boolean } | null;
}

/** The folded form of a column, as `foldName` folds text (`src/lib/fold-name.ts`). */
function folded(column: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`regexp_replace(translate(lower(${column}), ${FOLD_FROM}, ${FOLD_TO}), '[^a-z0-9]', '', 'g')`;
}

/** The counted-play rule of `work-plays.ts`, for one show: complete or partial, in a counting set. */
function playedIn(workIds: number[]): Prisma.Sql {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM segments seg
    JOIN entities se ON se.id = seg.id AND se."isPublic"
    LEFT JOIN entities pe ON pe.id = seg."parentId"
    JOIN sets st ON st.id = seg."setId"
    JOIN entities ste ON ste.id = st.id AND ste."isPublic"
    JOIN set_types stt ON stt.id = st."setTypeId" AND stt."includeInStats"
    WHERE st."showId" = sh.id AND seg."workId" = ANY(${workIds}::int[])
      AND seg.extent IN ('COMPLETE', 'PARTIAL')
      AND seg.delivery IS DISTINCT FROM 'RECORDING_PLAYED'
      AND (seg."parentId" IS NULL OR pe."isPublic"))`;
}

/** The low and high key of a show's date: a missing month or day covers the whole year or month. */
const LOW = Prisma.sql`(sh."dateYear" * 10000 + COALESCE(sh."dateMonth", 0) * 100 + COALESCE(sh."dateDay", 0))`;
const HIGH = Prisma.sql`(sh."dateYear" * 10000 + COALESCE(sh."dateMonth", 99) * 100 + COALESCE(sh."dateDay", 99))`;

function conditions(filter: ShowListFilter): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (!filter.all) parts.push(Prisma.sql`sh.status NOT IN ('SPURIOUS', 'CANCELED') AND (sht.id IS NULL OR sht."includeInStats")`);
  if (filter.fromKey !== null) parts.push(Prisma.sql`sh."dateYear" IS NOT NULL AND ${LOW} >= ${filter.fromKey}::int`);
  if (filter.toKey !== null) parts.push(Prisma.sql`sh."dateYear" IS NOT NULL AND ${HIGH} <= ${filter.toKey}::int`);
  if (filter.onMonth !== null && filter.onDay !== null) {
    parts.push(Prisma.sql`sh."dateMonth" = ${filter.onMonth}::int AND sh."dateDay" = ${filter.onDay}::int`);
  }
  if (filter.placeIds) parts.push(Prisma.sql`sh."placeId" IN (SELECT id FROM tree)`);
  if (filter.workIds) parts.push(playedIn(filter.workIds));
  if (filter.who) {
    const { bandIds, showIds } = filter.who;
    parts.push(Prisma.sql`(sh."bandId" = ANY(${bandIds}::int[]) OR sh.id = ANY(${showIds}::int[])
      OR EXISTS (SELECT 1 FROM sets ws JOIN entities wse ON wse.id = ws.id AND wse."isPublic"
                 WHERE ws."showId" = sh.id AND ws."bandId" = ANY(${bandIds}::int[])))`);
  }
  return parts.length === 0 ? Prisma.empty : Prisma.sql`AND ${Prisma.join(parts, " AND ")}`;
}

/** The filtered shows (every filter but the chips) and their public bands, by show and set. */
function filtered(filter: ShowListFilter): Prisma.Sql {
  return Prisma.sql`
    WITH RECURSIVE tree(id) AS (
      SELECT unnest(${filter.placeIds ?? []}::int[])
      UNION
      SELECT p.id FROM places p JOIN tree ON p."parentId" = tree.id
    ),
    base AS (
      SELECT sh.id, sh."dateYear", sh."dateMonth", sh."dateDay", sh."orderOnDate"
      FROM shows sh
      JOIN entities she ON she.id = sh.id AND she."isPublic"
      LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
      WHERE sh.slug IS NOT NULL ${conditions(filter)}
    ),
    pairs AS (
      SELECT b.id AS "showId", sh."bandId" AS "bandId" FROM base b
      JOIN shows sh ON sh.id = b.id JOIN entities be ON be.id = sh."bandId" AND be."isPublic"
      UNION
      SELECT b.id, st."bandId" FROM base b
      JOIN sets st ON st."showId" = b.id
      JOIN entities ste ON ste.id = st.id AND ste."isPublic"
      JOIN entities be ON be.id = st."bandId" AND be."isPublic"
    )`;
}

export interface ShowOrderRow {
  id: number;
  dateYear: number | null;
}

/** The shows that pass every filter, chips included, in date order (a missing part sorts first). */
export function loadShowListOrder(db: PrismaClient, filter: ShowListFilter): Promise<ShowOrderRow[]> {
  const chips = filter.chips
    ? Prisma.sql`WHERE b.id IN (
        SELECT p."showId" FROM pairs p JOIN bands bd ON bd.id = p."bandId"
        WHERE p."bandId" = ANY(${filter.chips.bandIds}::int[]) OR (${filter.chips.satIn}::boolean AND NOT bd."isHunterBand"))`
    : Prisma.empty;
  return db.$queryRaw<ShowOrderRow[]>(Prisma.sql`
    ${filtered(filter)}
    SELECT b.id, b."dateYear" FROM base b ${chips}
    ORDER BY COALESCE(b."dateYear", 0), COALESCE(b."dateMonth", 0), COALESCE(b."dateDay", 0), COALESCE(b."orderOnDate", 0), b.id`);
}

export interface ChipCountRow {
  /** A band, or null for the count of every band he sat in with, or -1 for all filtered shows. */
  bandId: number | null;
  total: number;
}

/** The count of each band chip, under every other filter, so a chip's count is what it lists. */
export function loadChipCounts(db: PrismaClient, filter: ShowListFilter): Promise<ChipCountRow[]> {
  return db.$queryRaw<ChipCountRow[]>(Prisma.sql`
    ${filtered(filter)}
    SELECT p."bandId" AS "bandId", count(*)::int AS total FROM pairs p GROUP BY p."bandId"
    UNION ALL
    SELECT NULL, count(DISTINCT p."showId")::int FROM pairs p JOIN bands bd ON bd.id = p."bandId" WHERE NOT bd."isHunterBand"
    UNION ALL
    SELECT -1, count(*)::int FROM base`);
}

export interface NameMatchRow {
  id: number;
  name: string;
  slug: string | null;
}

/** At most this many records match one text filter. */
export const MATCH_LIMIT = 20;

/** Public works whose title, other names or match spellings hold the folded text. */
export function findWorks(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  const inside = `%${text}%`;
  return db.$queryRaw<NameMatchRow[]>(Prisma.sql`
    SELECT w.id, w.title AS name, w.slug FROM works w JOIN entities e ON e.id = w.id AND e."isPublic"
    WHERE ${folded(Prisma.sql`w.title`)} LIKE ${inside}
      OR EXISTS (SELECT 1 FROM unnest(w."otherNames" || w."matchSpellings") AS o WHERE ${folded(Prisma.sql`o`)} LIKE ${inside})
    ORDER BY w.title, w.id LIMIT ${MATCH_LIMIT}`);
}

/** Public places with a public name that holds the folded text, with their latest public name. */
export function findPlaces(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  const inside = `%${text}%`;
  return db.$queryRaw<NameMatchRow[]>(Prisma.sql`
    SELECT p.id, p.slug,
      (SELECT pn2.name FROM place_names pn2 JOIN entities e2 ON e2.id = pn2.id AND e2."isPublic"
       WHERE pn2."placeId" = p.id ORDER BY pn2.position DESC LIMIT 1) AS name
    FROM places p JOIN entities e ON e.id = p.id AND e."isPublic"
    WHERE EXISTS (SELECT 1 FROM place_names pn JOIN entities ne ON ne.id = pn.id AND ne."isPublic"
                  WHERE pn."placeId" = p.id AND ${folded(Prisma.sql`pn.name`)} LIKE ${inside})
    ORDER BY p.id LIMIT ${MATCH_LIMIT}`);
}

/** Public bands whose name holds the folded text. */
export function findBands(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  const inside = `%${text}%`;
  return db.$queryRaw<NameMatchRow[]>(Prisma.sql`
    SELECT b.id, b.name, b.slug FROM bands b JOIN entities e ON e.id = b.id AND e."isPublic"
    WHERE ${folded(Prisma.sql`b.name`)} LIKE ${inside} OR ${folded(Prisma.sql`COALESCE(b."displayName", '')`)} LIKE ${inside}
    ORDER BY b.name, b.id LIMIT ${MATCH_LIMIT}`);
}

/** Public people whose name holds the folded text. Never the email, the key or the other names. */
export function findPeople(db: PrismaClient, text: string): Promise<NameMatchRow[]> {
  const inside = `%${text}%`;
  return db.$queryRaw<NameMatchRow[]>(Prisma.sql`
    SELECT pp.id, pp.name, pp.slug FROM people pp JOIN entities e ON e.id = pp.id AND e."isPublic"
    WHERE ${folded(Prisma.sql`pp.name`)} LIKE ${inside}
    ORDER BY pp.name, pp.id LIMIT ${MATCH_LIMIT}`);
}

/** The shows of the list's base with their band and date: what the appearance rules need. */
export function loadListShowFacts(db: PrismaClient, all: boolean): Promise<ShowFact[]> {
  const counted = all ? Prisma.empty : Prisma.sql`AND sh.status NOT IN ('SPURIOUS', 'CANCELED') AND (sht.id IS NULL OR sht."includeInStats")`;
  return db.$queryRaw<ShowFact[]>(Prisma.sql`
    SELECT sh.id, sh."bandId", sh."dateYear", sh."dateMonth", sh."dateDay"
    FROM shows sh
    JOIN entities she ON she.id = sh.id AND she."isPublic"
    LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
    WHERE sh.slug IS NOT NULL ${counted}`);
}

/** Every year with a counted public show, for the sitemap's year pages. */
export async function loadShowYears(db: PrismaClient): Promise<number[]> {
  const rows = await db.$queryRaw<{ year: number }[]>(Prisma.sql`
    SELECT DISTINCT sh."dateYear" AS year
    FROM shows sh
    JOIN entities she ON she.id = sh.id AND she."isPublic"
    LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
    WHERE sh.slug IS NOT NULL AND sh."dateYear" IS NOT NULL
      AND sh.status NOT IN ('SPURIOUS', 'CANCELED') AND (sht.id IS NULL OR sht."includeInStats")
    ORDER BY year`);
  return rows.map((row) => row.year);
}

const NAMED = { select: { name: true, ...ENTITY_FLAG } } as const;

/** What a show card needs from a show. Public fields only; never `legacyData`. */
export function loadCardShows(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...JOIN,
    where: { id: { in: ids }, ...PUBLIC_ENTITY },
    select: {
      id: true,
      slug: true,
      placeId: true,
      placeNameId: true,
      billedAs: true,
      timeLabel: true,
      status: true,
      statusCertainty: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateEndYear: true,
      dateEndMonth: true,
      dateEndDay: true,
      dateAsWritten: true,
      dateCertainty: true,
      placeCertainty: true,
      placeName: NAMED,
      place: { select: { id: true, slug: true, ...ENTITY_FLAG, names: { where: PUBLIC_ENTITY, orderBy: { position: "desc" }, take: 1, select: { name: true } } } },
      band: { select: { name: true, slug: true, ...ENTITY_FLAG } },
    },
  });
}

/** The public sets of the shows, in order. */
export function loadCardSets(db: PrismaClient, showIds: number[]) {
  return db.set.findMany({
    ...JOIN,
    where: { showId: { in: showIds }, ...PUBLIC_ENTITY },
    orderBy: [{ showId: "asc" }, { position: "asc" }],
    select: {
      id: true,
      showId: true,
      setType: { select: { name: true, displayName: true, includeInStats: true } },
      band: { select: { name: true, ...ENTITY_FLAG } },
    },
  });
}

/** Every public band, for the chips: Hunter's own bands each get one. */
export function loadChipBands(db: PrismaClient) {
  return db.band.findMany({ where: PUBLIC_ENTITY, orderBy: { name: "asc" }, select: { id: true, slug: true, name: true, isHunterBand: true } });
}

export type CardShowRow = Awaited<ReturnType<typeof loadCardShows>>[number];
export type CardSetRow = Awaited<ReturnType<typeof loadCardSets>>[number];
