import { parsePartialDate } from "@/lib/partial-date";
import type { Edit } from "@/lib/changes/draft-change";
import { personValue } from "@/lib/people/new-person";
import { sourceValue } from "@/lib/sources/new-source";
import type { DateText } from "./edit-types";

/**
 * Small pure helpers every record editor's edit builder uses: text to a stored value, a partial
 * date to its columns, and the create, update or delete of each row of a list. No database.
 */

export const orNull = (text: string) => (text.trim() === "" ? null : text.trim());

/** What a citation cites: a source, a recording or a contributor, with its aspect, place, date, excerpt and note. */
export interface CitedValues {
  aspect: string | null;
  sourceId?: number | null;
  recordingId?: number | null;
  contributorId?: number | null;
  /** The source that led to the cited source (item 201). */
  viaSourceId?: number | null;
  place: string;
  /** The date it was cited, `YYYY-MM-DD`, or empty. */
  citedOn?: string;
  /** PRIVATE: a short excerpt, the sentence as written. */
  excerpt?: string;
  note: string;
}

/**
 * Every stored value column of a citation, an empty one as null: what an update of a stored
 * citation compares (HSA-355). `citedOn` stays `YYYY-MM-DD` text, as the shared save reads a date.
 */
export const citationColumns = (c: CitedValues) => ({
  sourceId: c.sourceId || null,
  recordingId: c.recordingId || null,
  contributorId: c.contributorId || null,
  viaSourceId: c.viaSourceId || null,
  place: orNull(c.place),
  citedOn: orNull(c.citedOn ?? ""),
  excerpt: orNull(c.excerpt ?? ""),
  note: orNull(c.note),
});

/**
 * A changed citation's columns for an update: a source or a contributor the draft makes (a
 * negative ID, HSA-407) goes as the `ref` of its create, as in `citationFields`.
 */
export function citationUpdateFields(fields: Record<string, unknown>): Record<string, unknown> {
  const out = { ...fields };
  if (typeof out.sourceId === "number") out.sourceId = sourceValue(out.sourceId);
  if (typeof out.viaSourceId === "number") out.viaSourceId = sourceValue(out.viaSourceId);
  if (typeof out.contributorId === "number") out.contributorId = personValue(out.contributorId);
  return out;
}

/**
 * The stored columns of a new citation of a record, as the shared save names them: the one
 * builder for the record editors and the show editor (calculate once). An empty support, date or
 * excerpt is left out.
 */
export function citationFields(entityId: number, c: CitedValues) {
  const { sourceId, recordingId, contributorId, viaSourceId, place, citedOn, excerpt, note } = citationColumns(c);
  return {
    entityId,
    aspect: c.aspect,
    ...(sourceId ? { sourceId: sourceValue(sourceId) } : {}),
    ...(viaSourceId ? { viaSourceId: sourceValue(viaSourceId) } : {}),
    ...(recordingId ? { recordingId } : {}),
    ...(contributorId ? { contributorId: personValue(contributorId) } : {}),
    place,
    ...(citedOn ? { citedOn } : {}),
    ...(excerpt ? { excerpt } : {}),
    note,
  };
}

/** A list of other names, trimmed, with no blank and no repeat. */
export function cleanNames(names: string[]): string[] {
  return [...new Set(names.map((name) => name.trim()).filter((name) => name !== ""))];
}

export const same =(a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export interface BuiltEdits {
  edits: Edit[];
  /** Plain messages for the form. A non-empty list means: do not save. */
  problems: string[];
  /** Plain lines for the review step, such as what a change does to records that are not edited. A non-empty list opens the review, even for one edit. */
  notes?: string[];
}

/** An empty date, for a form row that starts with no date. */
export const NO_DATE: DateText = { year: "", month: "", day: "", endYear: "", endMonth: "", endDay: "", asWritten: "", certainty: "CONFIRMED" };

/** The date text as the stored columns of one date (the shared shape), or a message. `what` names the date in the message. */
export function dateParts(date: DateText, problems: string[], what: string) {
  const start = parsePartialDate(date.year, date.month, date.day);
  const end = parsePartialDate(date.endYear, date.endMonth, date.endDay);
  if (!start.ok) problems.push(`${what}: ${start.error}`);
  // Only the first letter goes to lower case: a person's name in `what` keeps its capitals.
  if (!end.ok) problems.push(`End of ${what.charAt(0).toLowerCase()}${what.slice(1)}: ${end.error}`);
  const none = { year: null, month: null, day: null };
  const [s, e] = [start.ok ? start.date : none, end.ok ? end.date : none];
  // A range whose end does not start after its whole start is refused by the save (rule 25), not
  // here: the editors build every row, and a stored bad row must not block a save that leaves it.
  return {
    dateYear: s.year,
    dateMonth: s.month,
    dateDay: s.day,
    dateEndYear: e.year,
    dateEndMonth: e.month,
    dateEndDay: e.day,
    dateAsWritten: orNull(date.asWritten),
    dateCertainty: date.certainty,
  };
}

/** The fields of an update: only the values that differ from the old ones. */
export const changedFields = (next: Record<string, unknown>, old: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(next).filter(([name, value]) => !same(value, old[name])));

/** A row's own edits: create when new, delete when removed, update when a column changed. */
export function rowEdits<T extends { key: string; id: number | null; rev: number; removed: boolean }>(
  type: string,
  rows: T[],
  baseRows: T[],
  values: (row: T, index: number) => Record<string, unknown> | null,
  updatable: boolean,
): Edit[] {
  const baseOf = new Map(baseRows.map((row) => [row.key, row]));
  const kept = rows.filter((row) => !row.removed);
  const edits: Edit[] = [];
  for (const row of rows) {
    const old = baseOf.get(row.key);
    if (row.id === null) {
      const fields = row.removed ? null : values(row, kept.indexOf(row));
      if (fields) edits.push({ op: "create", type, fields });
    } else if (old && row.removed) {
      edits.push({ op: "delete", type, id: row.id, rev: old.rev });
    } else if (old && updatable) {
      const next = values(row, kept.indexOf(row)) ?? {};
      const was = values(old, baseRows.filter((r) => !r.removed).indexOf(old)) ?? {};
      const fields = changedFields(next, was);
      if (Object.keys(fields).length > 0) edits.push({ op: "update", type, id: row.id, rev: old.rev, fields });
    }
  }
  return edits;
}
