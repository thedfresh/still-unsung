import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { PUBLIC_MAIN_PLACE_NAME } from "@/lib/data/places/main-name";
import { ENTITY_FLAG, allOf, visibleWhere, visibleWithin, type VisibleKind } from "@/lib/data/visibility";

/** Pieces that several public reads share. Not tied to one record type. */

/** Read a record with its relations in one query (`relationLoadStrategy`, HSA-163). */
export const JOIN = { relationLoadStrategy: "join" } as const;

/** The instruments of a lineup entry or a person, in the order they were entered. */
export const INSTRUMENT_NAMES = { orderBy: { id: "asc" }, select: { instrument: { select: { displayName: true } } } } as const;

type InstrumentRows = readonly { instrument: { displayName: string } }[];

/**
 * The instruments a member shows: the band's own for that member (the entry's), else the
 * musician's default instruments. One rule for the band page and the show page.
 */
export function memberInstruments(own: InstrumentRows, defaults: InstrumentRows): string[] {
  const rows = own.length > 0 ? own : defaults;
  return rows.map((item) => item.instrument.displayName);
}

/** A related record's name and whether it is public, for `publicName`. */
export const NAMED = { select: { name: true, ...ENTITY_FLAG } } as const;

/** The shared date shape of a dated record (schema, point 4): the parts, the end, as written, the certainty. */
export const DATE_PARTS = {
  dateYear: true,
  dateMonth: true,
  dateDay: true,
  dateEndYear: true,
  dateEndMonth: true,
  dateEndDay: true,
  dateAsWritten: true,
  dateCertainty: true,
} as const;

/** A one-query read of the public records among these IDs, in ID order: spread it into `findMany`. */
export function publicRead(kind: VisibleKind, ids: number[]) {
  return { ...JOIN, where: allOf({ id: { in: ids } }, visibleWhere(kind)), orderBy: { id: "asc" as const } };
}

/** The public segments among these IDs, with the fields of `select`, in ID order. */
export function publicSegments<S extends Prisma.SegmentSelect>(db: PrismaClient, ids: number[], select: S) {
  return db.segment.findMany({ ...publicRead("segment", ids), select });
}

/** The segments among these IDs whose words are public, and public themselves. */
export function wordsPublicWhere(ids: number[]) {
  return allOf({ id: { in: ids }, wordsPublic: true }, visibleWhere("segment"));
}

/** The variants of a public segment: a public entry of a public variant. Read inside the segment's own `where`. */
export const SEGMENT_VARIANTS_WHERE = { ...visibleWithin("segmentVariant", "segment"), variant: visibleWhere("variant") } as const;

/** What a line that names and links a show needs: its date, the place name it used and its place's main public name. */
export const SHOW_LINE = {
  id: true,
  slug: true,
  placeId: true,
  placeNameId: true,
  ...DATE_PARTS,
  placeCertainty: true,
  placeName: NAMED,
  place: { select: { id: true, slug: true, ...ENTITY_FLAG, ...PUBLIC_MAIN_PLACE_NAME } },
} as const;

/** The date, name used and place of public shows by id, for a line that names and links a show. */
export function loadShowLines(db: PrismaClient, ids: number[]) {
  return db.show.findMany({ ...publicRead("show", ids), select: SHOW_LINE });
}
