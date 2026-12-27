/**
 * Flag helpers for public reads (HSA-290, data-model item 47). The rule itself is the table in
 * `rules.ts`, read by `visibleWhere` (`where.ts`) and `visibleSql` (`sql.ts`).
 *
 * `ENTITY_FLAG`, `isShown` and `publicName` look at the own flag of a record that a row only
 * points at (a person, a band, a work): the name shows when that record is public. A record that
 * sits inside another one (a set, a segment) is read through `visibleWhere`, never through these.
 *
 * A note is not a record: it has its own flag, read here too (`PUBLIC_NOTE`).
 *
 * The private fields (the schema's `PRIVATE` marks) are a separate rule: `src/lib/visibility/`.
 */

/** A `where` on an `Entity` relation itself (a backlink's `from` or `to`): only public records. */
export const PUBLIC_ENTITY_ROW = { isPublic: true } as const;

/** Select whether a pointed-at record is public, to decide in code (`isShown`, `publicName`). */
export const ENTITY_FLAG = { entity: { select: { isPublic: true } } } as const;

/**
 * The record's own flag and its page text (item 144), for a page's own row. It replaces
 * `ENTITY_FLAG` in a select: spread it after. Read it on a row that `visibleWhere` proved public.
 */
export const PAGE_TEXT = { entity: { select: { isPublic: true, pageText: true } } } as const;

/** What `ENTITY_FLAG` selects. */
export interface Shown {
  entity: { isPublic: boolean };
}

/** What `isShown` proves about a record. */
type ShownRecord = { entity: { isPublic: true } };

/** True when the record exists and its own flag is public. Needs `ENTITY_FLAG` in the select. */
export function isShown<T extends Shown>(record: T | null | undefined): record is T & ShownRecord {
  return record?.entity.isPublic === true;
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

/**
 * The editors' side of the flag (HSA-312). `publicMarkOf` reads a record's mark into a form;
 * `publicMarkField` names it in the edits of the shared save. A form never writes the flag's name.
 */
export const publicMarkOf = (record: { isPublic: boolean }): boolean => record.isPublic;

export const publicMarkField = (mark: boolean): { isPublic: boolean } => ({ isPublic: mark });

/**
 * A stored row's own mark, as a change item keeps it (its `before` or `after`): false only when
 * the row says private. A row with no mark (a detail row), or no row, counts as public.
 */
export const storedMarkOf = (row: Record<string, unknown> | null): boolean => row?.isPublic !== false;

/** A stored note row's mark: a note is public only when its row says so. */
export const storedNoteIsPublic = (row: Record<string, unknown> | null): boolean => row?.isPublic === true;

/** Select the mark and the page text of a record's own `entities` row, for an editor's shared panel (HSA-313). */
export const PANEL_ENTITY_SELECT = { isPublic: true, pageText: true } as const;

/**
 * The two panel fields of a record that the save makes: no page text, and public, as the schema's
 * default (`Entity.isPublic`). A new set or segment in the show editor starts with them, and the
 * save writes either field only when the editor changed it.
 */
export const NEW_RECORD_PANEL_FIELDS: { pageText: string; publicMark: boolean } = { pageText: "", publicMark: true };

/** The panel's two fields, from the row that `PANEL_ENTITY_SELECT` read. */
export const panelFieldsOf = (entity: { isPublic: boolean; pageText: string | null }): { pageText: string; publicMark: boolean } => ({
  pageText: entity.pageText ?? "",
  publicMark: publicMarkOf(entity),
});
