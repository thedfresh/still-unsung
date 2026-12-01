import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PUBLIC_ENTITY } from "./visibility";

/**
 * The queries behind the public band pages (HSA-254). Each function is one query. Every select is
 * explicit and lists public fields only.
 *
 * One counting rule for the shows of a band, the same as the place pages (item 80): a public show
 * that is not spurious or canceled, and not of a show type that stays out of the stats. A show is
 * the band's when the show names the band, or one of its sets does (a guest set). Once per show.
 * The rules still open in HSA-29 are not applied, and the pages say the counts are provisional.
 */
const JOIN = { relationLoadStrategy: "join" } as const;

/** The counted shows, with their band: one row per show. */
export const COUNTED_SHOW_ROWS = Prisma.sql`
  FROM shows sh
  JOIN entities she ON she.id = sh.id AND she."isPublic"
  LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
  WHERE sh.status NOT IN ('SPURIOUS', 'CANCELED')
    AND (sht.id IS NULL OR sht."includeInStats")`;

/** Each counted show with each band it belongs to (the show's band, and the band of each set). */
const BAND_SHOWS = Prisma.sql`
  WITH counted AS (SELECT sh.id, sh."bandId" ${COUNTED_SHOW_ROWS}),
  pairs AS (
    SELECT c.id AS "showId", c."bandId" AS "bandId" FROM counted c WHERE c."bandId" IS NOT NULL
    UNION
    SELECT c.id, st."bandId" FROM counted c JOIN sets st ON st."showId" = c.id WHERE st."bandId" IS NOT NULL
  )`;

export interface BandCountRow {
  bandId: number;
  total: number;
}

/** The counted shows of every band, in one query. */
export function loadBandCounts(db: PrismaClient): Promise<BandCountRow[]> {
  return db.$queryRaw<BandCountRow[]>(Prisma.sql`
    ${BAND_SHOWS}
    SELECT "bandId", count(*)::int AS total FROM pairs GROUP BY "bandId"`);
}

/** The people who were ever a member of each band: a public entry, a public person, not absent. */
export function loadBandMemberCounts(db: PrismaClient): Promise<BandCountRow[]> {
  return db.$queryRaw<BandCountRow[]>(Prisma.sql`
    SELECT le."bandId" AS "bandId", count(DISTINCT le."personId")::int AS total
    FROM lineup_entries le
    JOIN entities e ON e.id = le.id AND e."isPublic"
    JOIN entities pe ON pe.id = le."personId" AND pe."isPublic"
    WHERE le."bandId" IS NOT NULL AND NOT le.absent
    GROUP BY le."bandId"`);
}

export interface BandShowOrderRow {
  showId: number;
}

/** The counted shows of one band, in date order (a missing part sorts first, as in the show order). */
export function loadBandShowOrder(db: PrismaClient, bandId: number): Promise<BandShowOrderRow[]> {
  return db.$queryRaw<BandShowOrderRow[]>(Prisma.sql`
    ${BAND_SHOWS}
    SELECT sh.id AS "showId" FROM shows sh JOIN pairs p ON p."showId" = sh.id AND p."bandId" = ${bandId}::int
    ORDER BY COALESCE(sh."dateYear", 0), COALESCE(sh."dateMonth", 0), COALESCE(sh."dateDay", 0),
      COALESCE(sh."orderOnDate", 0), sh.id`);
}

/** The band's name and flags. Public fields only. */
const BAND_LINE = { id: true, slug: true, name: true, isHunterBand: true, ...ENTITY_FLAG } as const;

/** The band page's own row, by slug. Null when no public band has the slug. */
export function loadPublicBandRow(db: PrismaClient, slug: string) {
  return db.band.findFirst({ ...JOIN, where: { slug, ...PUBLIC_ENTITY }, select: { ...BAND_LINE, updatedAt: true } });
}

/** Every band, for the list: the builder drops the private ones. */
export function loadAllBands(db: PrismaClient) {
  return db.band.findMany({ ...JOIN, orderBy: { id: "asc" }, select: BAND_LINE });
}

/** Bands by ID, public or not: the builder drops the private ones. */
export function loadBandsByIds(db: PrismaClient, ids: number[]) {
  return db.band.findMany({ ...JOIN, where: { id: { in: ids } }, select: BAND_LINE });
}

/** The public members of a band: public entries of public people, with dates, instruments and the sings flag. */
export function loadBandMembers(db: PrismaClient, bandId: number) {
  return db.lineupEntry.findMany({
    ...JOIN,
    where: { bandId, absent: false, ...PUBLIC_ENTITY, person: PUBLIC_ENTITY },
    orderBy: [{ dateYear: { sort: "asc", nulls: "first" } }, { id: "asc" }],
    select: {
      id: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateEndYear: true,
      dateEndMonth: true,
      dateEndDay: true,
      dateAsWritten: true,
      dateCertainty: true,
      sings: true,
      person: { select: { id: true, slug: true, name: true } },
      instruments: { orderBy: { id: "asc" }, select: { instrument: { select: { displayName: true } } } },
    },
  });
}

/** The public works written for the band (item 55), with the certainty of the claim. */
export function loadWorksWrittenFor(db: PrismaClient, bandId: number) {
  return db.work.findMany({
    ...JOIN,
    where: { writtenForBandId: bandId, ...PUBLIC_ENTITY },
    orderBy: { title: "asc" },
    select: { id: true, title: true, slug: true, writtenForCertainty: true },
  });
}

/** What a show line needs from a show: its date, the name it used and what it was billed as. */
export function loadBandShowLabels(db: PrismaClient, ids: number[]) {
  return db.show.findMany({
    ...JOIN,
    where: { id: { in: ids }, ...PUBLIC_ENTITY },
    select: {
      id: true,
      slug: true,
      placeId: true,
      placeNameId: true,
      billedAs: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateEndYear: true,
      dateEndMonth: true,
      dateEndDay: true,
      dateAsWritten: true,
      dateCertainty: true,
      placeCertainty: true,
      placeName: { select: { name: true, ...ENTITY_FLAG } },
      place: { select: { id: true, slug: true, ...ENTITY_FLAG, names: { where: PUBLIC_ENTITY, orderBy: { position: "desc" }, take: 1, select: { name: true } } } },
    },
  });
}

/** True when a public band has this slug: one small query, for the proxy's 404. */
export async function publicBandExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.band.count({ where: { slug, ...PUBLIC_ENTITY } })) > 0;
}

/** The address and last change of every public band with a slug, for the sitemap. */
export function loadPublicBandAddresses(db: PrismaClient) {
  return db.band.findMany({ where: { ...PUBLIC_ENTITY, slug: { not: null } }, orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
}

export type BandLineRow = Awaited<ReturnType<typeof loadAllBands>>[number];
export type PublicBandRowData = NonNullable<Awaited<ReturnType<typeof loadPublicBandRow>>>;
export type BandMemberRow = Awaited<ReturnType<typeof loadBandMembers>>[number];
export type BandShowLabelRow = Awaited<ReturnType<typeof loadBandShowLabels>>[number];
