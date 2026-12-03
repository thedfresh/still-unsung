import { publicMarkField } from "@/lib/data/visibility/filters";
import { parsePartialDate } from "@/lib/partial-date";
import type { Edit } from "@/lib/shows/edit-edits";
import type { CitationRow, CreditRow, DateText, NameRow, WorkDraft, WorkFields } from "./edit-types";

/**
 * The edits that turn the stored work (`base`) into the form's draft: one `update` of the work
 * and one create, update or delete for each part that changed. The edits have the shape of the
 * shared save (docs/CONVENTIONS.md, section 12). Pure: no database, no React.
 */

const orNull = (text: string) => (text.trim() === "" ? null : text.trim());

export interface BuiltEdits {
  edits: Edit[];
  /** Plain messages for the form. A non-empty list means: do not save. */
  problems: string[];
}

/** The three name lists of the work, from the one list of the form. A name is kept once. */
export function nameLists(names: NameRow[]): { otherNames: string[]; shownOtherNames: string[]; matchSpellings: string[] } {
  const seen = new Set<string>();
  const pick = (marks: string[]) =>
    names.flatMap((name) => {
      const text = name.text.trim();
      if (text === "" || !marks.includes(name.mark) || seen.has(`${name.mark === "spelling"}:${text}`)) return [];
      seen.add(`${name.mark === "spelling"}:${text}`);
      return [text];
    });
  const shownOtherNames = pick(["shown"]);
  const searchOnly = pick(["search"]);
  return { otherNames: [...shownOtherNames, ...searchOnly], shownOtherNames, matchSpellings: pick(["spelling"]) };
}

/** The date text as the three stored parts of one date, or a message. */
function dateParts(date: DateText, problems: string[]) {
  const start = parsePartialDate(date.year, date.month, date.day);
  const end = parsePartialDate(date.endYear, date.endMonth, date.endDay);
  if (!start.ok) problems.push(`Date written: ${start.error}`);
  if (!end.ok) problems.push(`End of the date written: ${end.error}`);
  const none = { year: null, month: null, day: null };
  const [s, e] = [start.ok ? start.date : none, end.ok ? end.date : none];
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

/** The columns of the work that the form edits, as the save names them. */
function workValues(fields: WorkFields, names: NameRow[], problems: string[]): Record<string, unknown> {
  if (fields.title.trim() === "") problems.push("Enter the title.");
  return {
    title: fields.title.trim(),
    titleStatus: fields.titleStatus,
    workKindId: fields.workKindId,
    traditional: fields.traditional,
    defaultDelivery: orNull(fields.defaultDelivery),
    writtenForBandId: fields.writtenForBandId,
    writtenForPersonId: fields.writtenForPersonId,
    writtenForCertainty: fields.writtenForCertainty,
    ...dateParts(fields.date, problems),
    placeWrittenId: fields.placeWrittenId,
    timeWritten: orNull(fields.timeWritten),
    displayVersionId: fields.displayVersionId,
    pageText: orNull(fields.pageText),
    ...publicMarkField(fields.publicMark),
    ...nameLists(names),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function workEdit(id: number, rev: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const old = workValues(base.fields, base.names, []);
  const next = workValues(draft.fields, draft.names, problems);
  const fields = Object.fromEntries(Object.entries(next).filter(([name, value]) => !same(value, old[name])));
  if (draft.fields.writtenForBandId !== null && draft.fields.writtenForPersonId !== null) problems.push("Written for: pick a band or a person, not both.");
  return Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Work", id, rev, fields }];
}

/** A row's own edits: create when new, delete when removed, update when a column changed. */
function rowEdits<T extends { key: string; id: number | null; rev: number; removed: boolean }>(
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
      const fields = Object.fromEntries(Object.entries(next).filter(([name, value]) => !same(value, was[name])));
      if (Object.keys(fields).length > 0) edits.push({ op: "update", type, id: row.id, rev: old.rev, fields });
    }
  }
  return edits;
}

function creditEdits(workId: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const values = (row: CreditRow, index: number) => {
    if (row.personId === null) {
      if (!row.removed) problems.push("Every credit needs a person.");
      return null;
    }
    return { workId, personId: row.personId, roleId: row.roleId, kind: row.kind, certainty: row.certainty, position: index };
  };
  return rowEdits("Credit", draft.credits, base.credits, values, true);
}

/** A note is attached by its own row. A note that no other record uses is deleted with its attachment. */
function noteEdits(workId: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const baseOf = new Map(base.notes.map((note) => [note.key, note]));
  const edits: Edit[] = [];
  for (const note of draft.notes) {
    const old = baseOf.get(note.key);
    const body = note.body.trim();
    if (!old) {
      if (note.removed) continue;
      if (body === "") problems.push("Write the note text.");
      edits.push({ op: "create", type: "Note", ref: note.key, fields: { body, ...publicMarkField(note.publicMark) } });
      edits.push({ op: "create", type: "NoteAttachment", fields: { noteId: { ref: note.key }, entityId: workId } });
    } else if (note.removed) {
      edits.push({ op: "delete", type: "NoteAttachment", id: old.attachmentId as number });
      if (old.alsoAttachedTo === 0) edits.push({ op: "delete", type: "Note", id: old.id as number, rev: old.rev });
    } else {
      if (body === "") problems.push("Write the note text.");
      const fields: Record<string, unknown> = {};
      if (body !== old.body) fields.body = body;
      if (note.publicMark !== old.publicMark) Object.assign(fields, publicMarkField(note.publicMark));
      if (Object.keys(fields).length > 0) edits.push({ op: "update", type: "Note", id: old.id as number, rev: old.rev, fields });
    }
  }
  return edits;
}

const TARGET_FIELD = { source: "sourceId", recording: "recordingId", contributor: "contributorId" } as const;

function citationEdits(workId: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const values = (row: CitationRow) => {
    const target = Number(row.target.trim());
    if (!Number.isInteger(target) || target <= 0) {
      problems.push(`Citation: enter the ${row.kind} ID as a whole number.`);
      return null;
    }
    return { entityId: workId, aspect: orNull(row.aspect), [TARGET_FIELD[row.kind]]: target, place: orNull(row.place), note: orNull(row.note) };
  };
  return rowEdits("Citation", draft.citations, base.citations, values, false);
}

function linkEdits(workId: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const externalIds = rowEdits(
    "ExternalId",
    draft.externalIds,
    base.externalIds,
    (row) => {
      if (row.value.trim() === "") {
        problems.push("Enter the value of each outside ID.");
        return null;
      }
      return { entityId: workId, linkSystemId: row.linkSystemId, value: row.value.trim() };
    },
    false,
  );
  const references = rowEdits(
    "Reference",
    draft.references,
    base.references,
    (row) => {
      const to = Number(row.target.trim());
      if (!Number.isInteger(to) || to <= 0) {
        problems.push("Reference: enter the record ID as a whole number.");
        return null;
      }
      return { fromId: workId, toId: to, referenceKindId: row.referenceKindId, certainty: row.certainty, note: orNull(row.note) };
    },
    false,
  );
  return [...externalIds, ...references];
}

/** Every edit of one save. The singers go through the same row helper as the credits. */
export function buildWorkEdits(workId: number, rev: number, base: WorkDraft, draft: WorkDraft): BuiltEdits {
  const problems: string[] = [];
  const singers = rowEdits(
    "WorkSinger",
    draft.singers,
    base.singers,
    (row) => ({ workId, personId: row.personId }),
    true,
  );
  const edits = [
    ...workEdit(workId, rev, base, draft, problems),
    ...creditEdits(workId, base, draft, problems),
    ...singers,
    ...noteEdits(workId, base, draft, problems),
    ...citationEdits(workId, base, draft, problems),
    ...linkEdits(workId, base, draft, problems),
  ];
  return { edits, problems: [...new Set(problems)] };
}
