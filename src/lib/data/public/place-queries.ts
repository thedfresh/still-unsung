import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, PUBLIC_ENTITY } from "./visibility";

/**
 * The queries behind the public place pages (HSA-253). Each function is one query. Every select is
 * explicit and lists public fields only.
 *
 * One counting rule for the shows of a place (data-model item 80, HSA-185): a public show with a
 * place, not spurious or canceled, and not of a show type that stays out of the stats (a studio
 * session; the old count included studio dates). A count at a place includes every place inside
 * it, at any depth. The rules still open in HSA-29 (partial dates, unknown status) are not applied,
 * and the pages say the counts are provisional.
 */
const JOIN = { relationLoadStrategy: "join" } as const;

const COUNTED_SHOWS = Prisma.sql`
  FROM shows sh
  JOIN entities she ON she.id = sh.id AND she."isPublic"
  LEFT JOIN show_types sht ON sht.id = sh."showTypeId"
  WHERE sh."placeId" IS NOT NULL
    AND sh.status NOT IN ('SPURIOUS', 'CANCELED')
    AND (sht.id IS NULL OR sht."includeInStats")`;

export interface PlaceCountRow {
  placeId: number;
  /** Counted shows at the place and at every place inside it. */
  total: number;
  /** Counted shows at the place itself. */
  direct: number;
}

/**
 * The count of every place, at each level of the tree, in one query. `UNION` (not `UNION ALL`)
 * stops a loop if a place were ever made its own ancestor.
 */
export function loadPlaceCounts(db: PrismaClient): Promise<PlaceCountRow[]> {
  return db.$queryRaw<PlaceCountRow[]>(Prisma.sql`
    WITH RECURSIVE counted AS (
      SELECT sh."placeId" AS pid, count(*)::int AS n ${COUNTED_SHOWS} GROUP BY sh."placeId"
    ),
    inside(root, id) AS (
      SELECT p.id, p.id FROM places p
      UNION
      SELECT i.root, c.id FROM inside i JOIN places c ON c."parentId" = i.id
    )
    SELECT i.root AS "placeId",
      COALESCE(sum(c.n), 0)::int AS total,
      COALESCE(sum(c.n) FILTER (WHERE i.id = i.root), 0)::int AS direct
    FROM inside i LEFT JOIN counted c ON c.pid = i.id
    GROUP BY i.root`);
}

export interface PlaceShowOrderRow {
  showId: number;
  placeId: number;
  placeNameId: number | null;
}

/** The counted shows at a place and inside it, in date order (a missing part sorts first, as in the show order). */
export function loadPlaceShowOrder(db: PrismaClient, placeId: number): Promise<PlaceShowOrderRow[]> {
  return db.$queryRaw<PlaceShowOrderRow[]>(Prisma.sql`
    WITH RECURSIVE tree(id) AS (
      SELECT ${placeId}::int
      UNION
      SELECT p.id FROM places p JOIN tree ON p."parentId" = tree.id
    )
    SELECT sh.id AS "showId", sh."placeId" AS "placeId", sh."placeNameId" AS "placeNameId"
    ${COUNTED_SHOWS} AND sh."placeId" IN (SELECT id FROM tree)
    ORDER BY COALESCE(sh."dateYear", 0), COALESCE(sh."dateMonth", 0), COALESCE(sh."dateDay", 0),
      COALESCE(sh."orderOnDate", 0), sh.id`);
}

/** The IDs of a place and of every place it is inside, with each one's parent: the chain, in any order. */
export function loadPlaceChainIds(db: PrismaClient, placeId: number): Promise<{ id: number; parentId: number | null }[]> {
  return db.$queryRaw<{ id: number; parentId: number | null }[]>(Prisma.sql`
    WITH RECURSIVE up(id, "parentId") AS (
      SELECT p.id, p."parentId" FROM places p WHERE p.id = ${placeId}::int
      UNION
      SELECT p.id, p."parentId" FROM places p JOIN up ON p.id = up."parentId"
    )
    SELECT id, "parentId" FROM up`);
}

/** A place with its kind, its flag and its public names, oldest name first (the last is the latest). */
const PLACE_LINE = {
  id: true,
  slug: true,
  parentId: true,
  placeKind: { select: { name: true } },
  ...ENTITY_FLAG,
  names: { where: PUBLIC_ENTITY, orderBy: { position: "asc" }, select: { id: true, name: true } },
} as const;

/** The place page's own row, by slug. Null when no public place has the slug. */
export function loadPublicPlaceRow(db: PrismaClient, slug: string) {
  return db.place.findFirst({
    ...JOIN,
    where: { slug, ...PUBLIC_ENTITY },
    select: { ...PLACE_LINE, updatedAt: true },
  });
}

/** Places by ID (the chain above a place), public or not: the builder drops the private ones. */
export function loadPlaceLines(db: PrismaClient, ids: number[]) {
  return db.place.findMany({ ...JOIN, where: { id: { in: ids } }, select: PLACE_LINE });
}

/** Every place directly inside a place (or every top-level place, with `null`), public or not. */
export function loadChildPlaces(db: PrismaClient, parentId: number | null) {
  return db.place.findMany({ ...JOIN, where: { parentId }, orderBy: { id: "asc" }, select: PLACE_LINE });
}

/** Every place, for the flat list and its towns and regions. A few thousand rows at most. */
export function loadAllPlaces(db: PrismaClient) {
  return db.place.findMany({ ...JOIN, orderBy: { id: "asc" }, select: PLACE_LINE });
}

const SHOW_LABEL = {
  id: true,
  slug: true,
  placeId: true,
  placeNameId: true,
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
} as const;

/** The date, name used and place of public shows, for a line that names and links a show. */
export function loadPlaceShowLabels(db: PrismaClient, ids: number[]) {
  return db.show.findMany({ ...JOIN, where: { id: { in: ids }, ...PUBLIC_ENTITY }, select: SHOW_LABEL });
}

export type PlaceLineRow = Awaited<ReturnType<typeof loadAllPlaces>>[number];
export type PublicPlaceRowData = NonNullable<Awaited<ReturnType<typeof loadPublicPlaceRow>>>;
export type PlaceShowLabelRow = Awaited<ReturnType<typeof loadPlaceShowLabels>>[number];

/** True when a public place has this slug: one small query, for the proxy's 404. */
export async function publicPlaceExists(slug: string, db: PrismaClient): Promise<boolean> {
  return (await db.place.count({ where: { slug, ...PUBLIC_ENTITY } })) > 0;
}

/** The address and last change of every public place with a slug, for the sitemap. */
export function loadPublicPlaceAddresses(db: PrismaClient) {
  return db.place.findMany({ where: { ...PUBLIC_ENTITY, slug: { not: null } }, orderBy: { id: "asc" }, select: { slug: true, updatedAt: true } });
}
