import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { LineupFact, ShowFact } from "@/lib/people/appearances";
import { joinShowOrder } from "@/lib/data/order";
import { ENTITY_FLAG, isNoneOrPublicSql, isPublicSql, PUBLIC_ENTITY } from "@/lib/data/visibility";
import { INSTRUMENT_NAMES, JOIN } from "./selects";
import { COUNTED_SHOW_ROWS } from "./band-queries";

/**
 * The queries behind the public people pages (HSA-254). Each function is one query. Every select
 * is explicit and lists only what the pages show. It never selects a private field (the schema's
 * `PRIVATE` marks, such as `email`), a private note or a citation's excerpt.
 */
/** Every counted show with its band, date and order: the base of the appearance rules. A few thousand rows. */
export function loadCountedShowFacts(db: PrismaClient): Promise<ShowFact[]> {
  return db.$queryRaw<ShowFact[]>(Prisma.sql`
    WITH counted AS (SELECT sh.id, sh."bandId", sh."dateYear", sh."dateMonth", sh."dateDay" ${COUNTED_SHOW_ROWS})
    SELECT c.id, c."bandId", c."dateYear", c."dateMonth", c."dateDay", so.ordinal
    FROM counted c ${joinShowOrder("c.id")}`);
}

type LineupRaw = Omit<LineupFact, "instruments"> & { instruments: string[] | null };

/**
 * The public lineup entries of one person, or of everyone with `null`. An entry is public through
 * the visibility view (its own flag and its show, set or segment), and with its person and its band.
 * A set or segment entry names the show of its set
 * (`targetShowId`). One query, with the instruments gathered in it.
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
      AND ${isPublicSql("le.id", "lineupEntry")} AND ${isPublicSql('le."personId"')}
      AND ${isNoneOrPublicSql('le."bandId"')}
    GROUP BY le.id, s1."showId", s2."showId"
    ORDER BY le.id`);
  return rows.map((row) => ({ ...row, instruments: row.instruments ?? [] }));
}

/** A person's name parts, instruments and flag. Never the email. */
const PERSON_LINE = {
  id: true,
  slug: true,
  name: true,
  firstName: true,
  lastName: true,
  ...ENTITY_FLAG,
  defaultInstruments: INSTRUMENT_NAMES,
} as const;

/** The person page's own row, by slug. Null when no public person has the slug. */
export function loadPublicPersonRow(db: PrismaClient, slug: string) {
  return db.person.findFirst({ ...JOIN, where: { slug, ...PUBLIC_ENTITY }, select: { ...PERSON_LINE, updatedAt: true } });
}

/** Every public person with a page, for the list. */
export function loadAllPeople(db: PrismaClient) {
  return db.person.findMany({ ...JOIN, where: { ...PUBLIC_ENTITY, slug: { not: null } }, orderBy: { id: "asc" }, select: PERSON_LINE });
}

/** The public songs a person sang: vocal entries on public segments of public works, with the show of each. */
export function loadSungSegments(db: PrismaClient, personId: number) {
  return db.vocalEntry.findMany({
    ...JOIN,
    // A public vocal entry sits in a public segment, set and show (the visibility view).
    where: { personId, ...PUBLIC_ENTITY, segment: { work: PUBLIC_ENTITY } },
    orderBy: { id: "asc" },
    select: {
      role: true,
      segment: { select: { workId: true, work: { select: { id: true, title: true, slug: true } }, set: { select: { showId: true } } } },
    },
  });
}

/** The public credits of a person on public works: the role, the kind and the certainty. */
export function loadPersonCredits(db: PrismaClient, personId: number) {
  return db.credit.findMany({
    ...JOIN,
    where: { personId, ...PUBLIC_ENTITY, work: PUBLIC_ENTITY },
    orderBy: [{ id: "asc" }],
    select: { id: true, kind: true, certainty: true, role: { select: { name: true } }, work: { select: { title: true, slug: true } } },
  });
}

/** True when a public person has this slug: one small query, for the proxy's 404. */
export async function publicPersonExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.person.count({ where: { slug, ...PUBLIC_ENTITY } })) > 0;
}

/** The address and last change of every public person with a slug, for the sitemap. */
export function loadPublicPersonAddresses(db: PrismaClient) {
  return db.person.findMany({ where: { ...PUBLIC_ENTITY, slug: { not: null } }, orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
}

export type PersonLineRow = Awaited<ReturnType<typeof loadAllPeople>>[number];
export type PublicPersonRowData = NonNullable<Awaited<ReturnType<typeof loadPublicPersonRow>>>;
export type SungSegmentRow = Awaited<ReturnType<typeof loadSungSegments>>[number];
export type PersonCreditRow = Awaited<ReturnType<typeof loadPersonCredits>>[number];
