import type { Edit } from "@/lib/changes/draft-change";

/**
 * A place or a band made inside the show editor (HSA-335), the same way as a new person (item
 * 152, `src/lib/people/new-person.ts`). Until the save, the draft holds the record as a negative
 * ID with the typed name as the label. The save makes it in the same call as the show change that
 * uses it: a `create` with a `ref`, and the show points at that `ref`. One change and one undo
 * cover both. A show has one place and one band, so one placeholder ID is enough for each.
 *
 * A bill act can be a new band too (HSA-354). The show's own new band is `NEW_RECORD_ID`; an act
 * typed with the same name is that band. The bill's other new bands count down from -2, each with
 * its own `ref`, as new people do (`newBandNamed`).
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

/** The `ref` of a new band: the show's own new band has the plain one. */
const bandRef = (id: number): string => (id === NEW_RECORD_ID ? REFS.band : `${REFS.band}-${-id}`);

/** The key of the change that makes a new band: the same words as its `ref`. */
export const newBandChangeKey = (id: number): string => bandRef(id);

/** The typed name as the record keeps it: trimmed, with single spaces. */
export const typedName = (text: string): string => text.trim().replace(/\s+/g, " ");

/**
 * The record for a typed name, for a kind whose placeholders count down from -1 (a person, a
 * source): the new record the draft already has with that name (one record for one name), else a
 * new placeholder below all others. `existing` are the draft's new records of that kind.
 *
 * A form keeps its pick outside the draft until it is added, so two forms of one editor session
 * could both take -1. `made` is the session's list of every record made so far: it is searched
 * too, and the result is added to it, so the next placeholder is below all that were ever used.
 */
export function newNamed(name: string, existing: Array<{ id: number; label: string }>, made: Array<{ id: number; label: string }> = []): { id: number; label: string } {
  const label = typedName(name);
  const known = [...existing, ...made];
  const same = known.find((record) => record.label.toLowerCase() === label.toLowerCase());
  const record = same ?? { id: Math.min(0, ...known.map((r) => r.id)) - 1, label };
  if (!made.some((r) => r.id === record.id)) made.push(record);
  return record;
}

/** The new records (a negative ID) among these rows, each once, in order of first use: a person, a source. */
export function newOf(rows: Array<{ id: number | null | undefined; label: string }>): Array<{ id: number; label: string }> {
  const seen = new Map<number, { id: number; label: string }>();
  for (const row of rows) if (isNewRecord(row.id) && !seen.has(row.id)) seen.set(row.id, { id: row.id, label: row.label });
  return [...seen.values()];
}

/**
 * The band for a name typed on the bill: the draft's new band with that name (one band for one
 * name), else a new placeholder below all others. `existing` are the draft's new bands.
 */
export function newBandNamed(name: string, existing: Array<{ id: number; label: string }>): { id: number; label: string } {
  const label = typedName(name);
  const same = existing.find((band) => band.label.toLowerCase() === label.toLowerCase());
  return same ?? { id: Math.min(NEW_RECORD_ID, ...existing.map((band) => band.id)) - 1, label };
}

/** What the show sends for a record: the ID of a stored one, or the `ref` of the one the save makes. */
export const recordValue = (kind: NewRecordKind, id: number | null): number | null | { ref: string } =>
  isNewRecord(id) ? { ref: kind === "band" ? bandRef(id) : REFS[kind] } : id;

/** What the show sends for its place name: the new place's one name is a `ref` too. */
export const placeNameValue = (id: number | null): number | null | { ref: string } => (isNewRecord(id) ? { ref: REFS.placeName } : id);

/**
 * A work made in the source editor's contents (HSA-515), the same way as a new person: a negative
 * ID per typed title (`newNamed`), and a `create` with its own `ref`. A new work takes the usual
 * work kind (`usualWorkKindId`), as the show editor's new work does.
 */
export const NEW_WORK_NEEDS_KIND = "A new work needs a work kind. Add one in the lists first.";

/** The `ref` of a new work's create edit. */
export const newWorkRef = (id: number): string => `new-work-${-id}`;

/** What a row sends for its work: the ID of a stored work, or the `ref` of the one the save makes. */
export const workValue = (id: number): number | { ref: string } => (isNewRecord(id) ? { ref: newWorkRef(id) } : id);

/** The create edit of one new work: its title and the usual work kind. */
export const newWorkEdit = (work: { id: number; label: string }, workKindId: number): Edit => ({ op: "create", type: "Work", ref: newWorkRef(work.id), fields: { title: work.label, workKindId } });

/** The create edits of a new record with this name. `id` tells a bill's new band from the show's. */
export function newRecordEdits(kind: NewRecordKind, name: string, id: number = NEW_RECORD_ID): Edit[] {
  if (kind === "band") return [{ op: "create", type: "Band", ref: bandRef(id), fields: { name } }];
  return [
    { op: "create", type: "Place", ref: REFS.place, fields: {} },
    { op: "create", type: "PlaceName", ref: REFS.placeName, fields: { placeId: { ref: REFS.place }, name, position: 1 } },
  ];
}
