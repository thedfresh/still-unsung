import { changedFields, cleanNames, dateParts, orNull, rowEdits, type BuiltEdits } from "@/lib/records/edit-values";
import { slugValue } from "@/lib/records/slug-edit";
import { panelValues } from "@/lib/records/panel-edits";
import { panelEdits } from "@/lib/records/record-edits";
import type { Edit } from "@/lib/shows/edit-edits";
import { SOURCE_TEXT_MAX, SOURCE_TEXT_TOO_LONG } from "@/lib/validation/source-text";
import { sourceWorkColumns } from "./source-work-values";
import type { ContentRow, CreatorRow, SourceDraft } from "./edit-types";

/**
 * The edits that turn the stored source (`base`) into the form's draft: one `update` of the source,
 * and a create, update or delete for each content row and creator. The edits have the shape of the
 * shared save (docs/CONVENTIONS.md, section 12). A source linked to Zotero (`linked`) never sends
 * its title, date or creators: Zotero gives them (save rule 22, which also refuses them in the
 * save). Pure: no database, no React.
 */

function whole(text: string, problems: string[], what: string): number | null {
  if (text.trim() === "") return null;
  const value = Number(text.trim());
  if (Number.isInteger(value) && value > 0) return value;
  problems.push(`${what} must be a whole number.`);
  return null;
}

function sourceValues(draft: SourceDraft, linked: boolean, problems: string[]): Record<string, unknown> {
  const { fields } = draft;
  if (fields.key.trim() === "") problems.push("Enter the key.");
  const own = linked ? {} : { title: fields.title.trim(), ...dateParts(draft.date, problems, "Date of the source") };
  if (!linked && fields.title.trim() === "") problems.push("Enter the title.");
  return {
    key: fields.key.trim(),
    ...slugValue(fields, problems),
    sourceKindId: fields.sourceKindId === "" ? null : Number(fields.sourceKindId),
    otherNames: cleanNames(draft.otherNames),
    licenseCode: orNull(fields.licenseCode),
    licenseUrl: orNull(fields.licenseUrl),
    rightsHolder: orNull(fields.rightsHolder),
    creditLine: orNull(fields.creditLine),
    sourceUrl: orNull(fields.sourceUrl),
    extractedText: fields.extractedText.trim() === "" ? null : fields.extractedText,
    ...own,
    ...panelValues(fields),
  };
}

function contentEdits(sourceId: number, base: SourceDraft, draft: SourceDraft, problems: string[]): Edit[] {
  const values = (row: ContentRow, index: number): Record<string, unknown> | null => {
    if (row.workId === null) {
      problems.push(`Content ${index + 1} needs a work.`);
      return null;
    }
    const versionId = whole(row.versionId, problems, `The version of content ${index + 1}`);
    const position = whole(row.position, problems, `The order of content ${index + 1}`);
    return sourceWorkColumns({ sourceId, workId: row.workId, versionId, place: row.place }, position);
  };
  return rowEdits("SourceWork", draft.contents, base.contents, values, true);
}

const creatorChanged = (row: CreatorRow, old: CreatorRow) => row.name.trim() !== old.name || row.creatorType.trim() !== old.creatorType || row.personId !== old.personId;

/**
 * A creator has no version number, so the save cannot update it: a changed creator is a delete and
 * a create, and the new row takes a position after every stored one (the position is unique in the
 * source). The draft's order is the stored order (HSA-511): from the first creator that is new,
 * changed or moved, every creator after it is made again at the end too. A creator that keeps
 * its place is not written. A creator of a linked source is never written.
 */
function creatorEdits(sourceId: number, base: SourceDraft, draft: SourceDraft, problems: string[]): Edit[] {
  let next = Math.max(0, ...base.creators.map((row) => row.position)) + 1;
  const baseOf = new Map(base.creators.map((row) => [row.key, row]));
  const edits: Edit[] = [];
  const create = (row: CreatorRow) => {
    if (row.name.trim() === "" || row.creatorType.trim() === "") problems.push("Every creator needs a name and a type.");
    edits.push({ op: "create", type: "SourceCreator", fields: { sourceId, position: next++, name: row.name.trim(), creatorType: row.creatorType.trim(), personId: row.personId } });
  };
  /** The position of the last creator that stays where it is stored. */
  let last = Number.NEGATIVE_INFINITY;
  /** True once a creator went to the end: every creator after it follows, so the order holds. */
  let tail = false;
  for (const row of draft.creators) {
    const old = baseOf.get(row.key);
    if (!old) {
      if (!row.removed) create(row);
      tail ||= !row.removed;
    } else if (row.removed) {
      edits.push({ op: "delete", type: "SourceCreator", id: old.id as number });
    } else if (tail || creatorChanged(row, old) || old.position < last) {
      create(row);
      edits.push({ op: "delete", type: "SourceCreator", id: old.id as number });
      tail = true;
    } else last = old.position;
  }
  return edits;
}

/** Every edit of one save. */
export function buildSourceEdits(sourceId: number, rev: number, linked: boolean, base: SourceDraft, draft: SourceDraft): BuiltEdits {
  const problems: string[] = [];
  const fields = changedFields(sourceValues(draft, linked, problems), sourceValues(base, linked, []));
  // Only a changed text is checked, so a stored text over the cap never blocks the source's other saves.
  if (typeof fields.extractedText === "string" && fields.extractedText.length > SOURCE_TEXT_MAX) problems.push(SOURCE_TEXT_TOO_LONG);
  const source: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Source", id: sourceId, rev, fields }];
  const creators = linked ? [] : creatorEdits(sourceId, base, draft, problems);
  const edits = [...source, ...contentEdits(sourceId, base, draft, problems), ...creators, ...panelEdits(sourceId, base, draft, problems)];
  return { edits, problems: [...new Set(problems)] };
}
