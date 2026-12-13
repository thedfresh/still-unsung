import { changedFields, dateParts, rowEdits, orNull, type BuiltEdits } from "@/lib/records/edit-values";
import { newPeopleOf, newPersonEdit, newPersonRef, personValue } from "@/lib/people/new-person";
import { panelValues } from "@/lib/records/panel-edits";
import { newFieldEdits, onceEach, panelEdits } from "@/lib/records/record-edits";
import { recordValue } from "@/lib/records/new-records";
import { slugValue } from "@/lib/records/slug-edit";
import type { Edit } from "@/lib/shows/edit-edits";
import { coverColumns } from "./credit-cover";
import { sourceWorkColumns } from "@/lib/sources/source-work-values";
import type { AppearanceRow, CreditRow, NameRow, WorkDraft, WorkFields } from "./edit-types";

/**
 * The edits that turn the stored work (`base`) into the form's draft: one `update` of the work
 * and one create, update or delete for each part that changed. The edits have the shape of the
 * shared save (docs/CONVENTIONS.md, section 12). The shared panel's edits come from
 * `src/lib/records/panel-edits.ts`. Pure: no database, no React.
 */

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

/** The columns of the work that the form edits, as the save names them. */
function workValues(fields: WorkFields, names: NameRow[], problems: string[]): Record<string, unknown> {
  if (fields.title.trim() === "") problems.push("Enter the title.");
  return {
    title: fields.title.trim(),
    ...slugValue(fields, problems),
    titleStatus: fields.titleStatus,
    workKindId: fields.workKindId,
    traditional: fields.traditional,
    defaultDelivery: orNull(fields.defaultDelivery),
    writtenForBandId: recordValue("band", fields.writtenForBandId),
    writtenForPersonId: fields.writtenForPersonId === null ? null : personValue(fields.writtenForPersonId),
    writtenForCertainty: fields.writtenForCertainty,
    ...dateParts(fields.date, problems, "Date written"),
    placeWrittenId: recordValue("place", fields.placeWrittenId),
    timeWritten: orNull(fields.timeWritten),
    displayVersionId: fields.displayVersionId,
    ...panelValues(fields),
    ...nameLists(names),
  };
}

function workEdit(id: number, rev: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const old = workValues(base.fields, base.names, []);
  const next = workValues(draft.fields, draft.names, problems);
  const fields = changedFields(next, old);
  if (draft.fields.writtenForBandId !== null && draft.fields.writtenForPersonId !== null) problems.push("Written for: pick a band or a person, not both.");
  return Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Work", id, rev, fields }];
}

function creditEdits(workId: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const values = (row: CreditRow, index: number) => {
    if (row.personId === null) {
      if (!row.removed) problems.push("Every credit needs a person.");
      return null;
    }
    return { ...coverColumns(workId, row), personId: personValue(row.personId), roleId: row.roleId, kind: row.kind, certainty: row.certainty, position: index };
  };
  return rowEdits("Credit", draft.credits, base.credits, values, true);
}

/**
 * The people the work's draft names, in order: each live credit's person, then "Written for" the
 * person. A "+ New person" in either gets a negative ID; one pass over both means one typed name
 * is one new person (item 152, HSA-513).
 */
export function workPeopleOf(draft: WorkDraft): Array<{ id: number; label: string }> {
  const credits = draft.credits.filter((row) => !row.removed).map((row) => ({ id: row.personId, label: row.personLabel }));
  return newPeopleOf([...credits, { id: draft.fields.writtenForPersonId, label: draft.fields.writtenForPersonLabel }]);
}

/** The creates of the new people the edits name, once for each name, to go first in the same save. */
function newPeopleEdits(draft: WorkDraft, edits: readonly Edit[]): Edit[] {
  const refOf = (value: unknown) => (value as { ref?: string } | null | undefined)?.ref ?? [];
  const refs = new Set(edits.flatMap((edit) => [refOf(edit.fields?.personId), refOf(edit.fields?.writtenForPersonId)].flat()));
  return workPeopleOf(draft)
    .filter((person) => refs.has(newPersonRef(person.id)))
    .map(newPersonEdit);
}

/**
 * The work's rows on sources: the same `SourceWork` rows the source editor's Contents writes. A
 * new row has no order in the source, and a changed row keeps its order. A kept draft from before
 * this section has no list.
 */
function appearanceEdits(workId: number, base: WorkDraft, draft: WorkDraft, problems: string[]): Edit[] {
  const values = (row: AppearanceRow, index: number) => {
    if (row.sourceId === null) {
      if (!row.removed) problems.push(`Appears on ${index + 1} needs a source.`);
      return null;
    }
    return sourceWorkColumns({ sourceId: row.sourceId, workId, versionId: row.versionId, place: row.place });
  };
  return rowEdits("SourceWork", draft.appearances ?? [], base.appearances ?? [], values, true);
}

/** Every edit of one save. The singers go through the same row helper as the credits. */
export function buildWorkEdits(workId: number, rev: number, base: WorkDraft, draft: WorkDraft): BuiltEdits {
  const problems: string[] = [];
  const singers = rowEdits("WorkSinger", draft.singers, base.singers, (row) => ({ workId, personId: row.personId }), true);
  // A person made in a credit and in a citation is one new person: one create.
  const own = [...workEdit(workId, rev, base, draft, problems), ...creditEdits(workId, base, draft, problems)];
  const edits = onceEach([
    ...newPeopleEdits(draft, own),
    // A new band or place of "Written for" and "Place written" (HSA-515); a cleared field makes none.
    ...newFieldEdits("band", draft.fields.writtenForBandId, draft.fields.writtenForBandLabel),
    ...newFieldEdits("place", draft.fields.placeWrittenId, draft.fields.placeWrittenLabel),
    ...own,
    ...singers,
    ...appearanceEdits(workId, base, draft, problems),
    ...panelEdits(workId, base, draft, problems),
  ]);
  return { edits, problems: [...new Set(problems)] };
}
