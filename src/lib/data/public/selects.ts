import { ENTITY_FLAG, PUBLIC_ENTITY } from "@/lib/data/visibility";
import type { PublicDateParts } from "./show-types";

/** Pieces that several public reads share. Not tied to one record type. */

/** Read a record with its relations in one query (`relationLoadStrategy`, HSA-163). */
export const JOIN = { relationLoadStrategy: "join" } as const;

/** The instruments of a lineup entry or a person, in the order they were entered. */
export const INSTRUMENT_NAMES = { orderBy: { id: "asc" }, select: { instrument: { select: { displayName: true } } } } as const;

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

/** The date of a row read with `DATE_PARTS`, as the public types give it. */
export function datePartsOf(row: PublicDateParts): PublicDateParts {
  const { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay, dateAsWritten, dateCertainty } = row;
  return { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay, dateAsWritten, dateCertainty };
}

/** A one-query read of the public records among these IDs, in ID order: spread it into `findMany`. */
export function publicRead(ids: number[]) {
  return { ...JOIN, where: { id: { in: ids }, ...PUBLIC_ENTITY }, orderBy: { id: "asc" as const } };
}

/** What a line that names and links a show needs: its date, the place name it used and its place's latest public name. */
export const SHOW_LINE = {
  id: true,
  slug: true,
  placeId: true,
  placeNameId: true,
  ...DATE_PARTS,
  placeCertainty: true,
  placeName: NAMED,
  place: { select: { id: true, slug: true, ...ENTITY_FLAG, names: { where: PUBLIC_ENTITY, orderBy: { position: "desc" }, take: 1, select: { name: true } } } },
} as const;
