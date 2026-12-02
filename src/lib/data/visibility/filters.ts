/**
 * The one visibility rule for public reads (HSA-269, data-model item 47): a record is public when
 * its `Entity` flag is true and the record it sits inside is public too. The database view
 * `record_visibility` (Prisma view `RecordVisibility`) holds the rule; these pieces read it in a
 * Prisma `where` or `select`, and `sql.ts` reads it in raw SQL. The parents are listed on the view
 * in `prisma/schema.prisma`: a set's show, a segment's set, show and parent segments, and so on.
 *
 * A public read never decides visibility with the flag itself: it uses these helpers. A note is
 * not a record: it has its own flag, read here too (`PUBLIC_NOTE`).
 *
 * The private fields (the schema's `PRIVATE` marks) are a separate rule: `src/lib/visibility/`.
 */

/** A `where` on an `Entity` relation itself (a backlink's `from` or `to`): only public records. */
export const PUBLIC_ENTITY_ROW = { visibility: { is: { isPublic: true } } } as const;

/** A `where` on any record: only rows whose record is public. Spread it into the `where`. */
export const PUBLIC_ENTITY = { entity: PUBLIC_ENTITY_ROW } as const;

/** Select whether a record is public, to decide in code (`isShown`, `publicName`). */
export const ENTITY_FLAG = { entity: { select: { visibility: { select: { isPublic: true } } } } } as const;

/** What `ENTITY_FLAG` selects. */
export interface Shown {
  entity: { visibility: { isPublic: boolean } | null };
}

/** What `isShown` proves about a record. */
type ShownRecord = { entity: { visibility: { isPublic: true } } };

/** True when the record exists and is public. Needs `ENTITY_FLAG` in the select. */
export function isShown<T extends Shown>(record: T | null | undefined): record is T & ShownRecord {
  return record?.entity.visibility?.isPublic === true;
}

/** The name of a related record, or null when the record is missing or not public. */
export function publicName(record: ({ name: string } & Shown) | null | undefined): string | null {
  return isShown(record) ? record.name : null;
}

/** A `where` on a note: only public notes. */
export const PUBLIC_NOTE = { isPublic: true } as const;

/** Select a note's flag, to decide in code (`isPublicNote`). */
export const NOTE_FLAG = { isPublic: true } as const;

/** True when the note exists and is public. Needs `NOTE_FLAG` in the select. */
export function isPublicNote<T extends { isPublic: boolean }>(note: T | null | undefined): note is T & { isPublic: true } {
  return note?.isPublic === true;
}
