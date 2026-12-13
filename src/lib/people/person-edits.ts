import { changedFields, cleanNames, orNull, type BuiltEdits } from "@/lib/records/edit-values";
import { instrumentEdits } from "@/lib/records/instrument-edits";
import { slugValue } from "@/lib/records/slug-edit";
import { panelValues } from "@/lib/records/panel-edits";
import { panelEdits } from "@/lib/records/record-edits";
import type { Edit } from "@/lib/shows/edit-edits";
import type { PersonDraft } from "./edit-types";

/**
 * The edits that turn the stored person (`base`) into the form's draft. The edits have the shape
 * of the shared save (docs/CONVENTIONS.md, section 12). The refusal of a change to Robert Hunter's
 * key is a rule of the shared save, not of this editor. Pure: no database, no React.
 */

function personValues(draft: PersonDraft, problems: string[]): Record<string, unknown> {
  const { fields } = draft;
  if (fields.name.trim() === "") problems.push("Enter the name.");
  if (fields.key.trim() === "") problems.push("Enter the key.");
  return {
    name: fields.name.trim(),
    firstName: orNull(fields.firstName),
    lastName: orNull(fields.lastName),
    key: fields.key.trim(),
    ...slugValue(fields, problems),
    email: orNull(fields.email),
    otherNames: cleanNames(draft.otherNames),
    ...panelValues(fields),
  };
}

/** Every edit of one save. */
export function buildPersonEdits(personId: number, rev: number, base: PersonDraft, draft: PersonDraft): BuiltEdits {
  const problems: string[] = [];
  const fields = changedFields(personValues(draft, problems), personValues(base, []));
  const person: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Person", id: personId, rev, fields }];
  const edits = [...person, ...instrumentEdits("PersonInstrument", "personId", personId, base.instruments, draft.instruments), ...panelEdits(personId, base, draft, problems)];
  return { edits, problems: [...new Set(problems)] };
}
