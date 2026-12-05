import type { Edit } from "@/lib/shows/edit-edits";

/**
 * A place or a band made inside the show editor (HSA-335), the same way as a new person (item
 * 152, `src/lib/people/new-person.ts`). Until the save, the draft holds the record as a negative
 * ID with the typed name as the label. The save makes it in the same call as the show change that
 * uses it: a `create` with a `ref`, and the show points at that `ref`. One change and one undo
 * cover both. A show has one place and one band, so one placeholder ID is enough for each.
 *
 * What a new record needs to exist: a band needs its name only. It is not one of Hunter's own bands
 * (the user, 2026-12-04: a new Hunter band is next to impossible); that is the column default on
 * every write path (HSA-344), so the edit does not send it. A place has no name of its own,
 * so it is a `Place` with one `PlaceName` (item 81). The save gives both their slugs. Pure: no
 * database, no React.
 */

export type NewRecordKind = "place" | "band";

/** The placeholder ID of the show's new place or new band. */
export const NEW_RECORD_ID = -1;

/** True for the placeholder ID of a record the draft will make. */
export const isNewRecord = (id: number | null | undefined): id is number => typeof id === "number" && id < 0;

/** The key of the change that makes the new record, so the show change can need it. */
export const newRecordChangeKey = (kind: NewRecordKind): string => `new-${kind}`;

/** The `ref` of each create edit. */
const REFS = { place: "new-place", placeName: "new-place-name", band: "new-band" } as const;

/** The typed name as the record keeps it: trimmed, with single spaces. */
export const typedName = (text: string): string => text.trim().replace(/\s+/g, " ");

/** What the show sends for a record: the ID of a stored one, or the `ref` of the one the save makes. */
export const recordValue = (kind: NewRecordKind, id: number | null): number | null | { ref: string } => (isNewRecord(id) ? { ref: REFS[kind] } : id);

/** What the show sends for its place name: the new place's one name is a `ref` too. */
export const placeNameValue = (id: number | null): number | null | { ref: string } => (isNewRecord(id) ? { ref: REFS.placeName } : id);

/** The create edits of a new record with this name. */
export function newRecordEdits(kind: NewRecordKind, name: string): Edit[] {
  if (kind === "band") return [{ op: "create", type: "Band", ref: REFS.band, fields: { name } }];
  return [
    { op: "create", type: "Place", ref: REFS.place, fields: {} },
    { op: "create", type: "PlaceName", ref: REFS.placeName, fields: { placeId: { ref: REFS.place }, name, position: 1 } },
  ];
}
