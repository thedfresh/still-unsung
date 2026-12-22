import { changedFields, cleanNames, dateParts, orNull, rowEdits, type BuiltEdits } from "@/lib/records/edit-values";
import { slugValue } from "@/lib/records/slug-edit";
import { panelValues } from "@/lib/records/panel-edits";
import { newWorkEdits, panelEdits } from "@/lib/records/record-edits";
import { workValue } from "@/lib/records/new-records";
import type { Edit } from "@/lib/shows/edit-edits";
import { SOURCE_TEXT_MAX, SOURCE_TEXT_TOO_LONG } from "@/lib/validation/source-text";
import { sourceWorkColumns } from "./source-work-values";
import { itemName, itemNamesByKey } from "@/lib/data/labels/item-label";
import type { ContentRow, CreatorRow, SourceDraft } from "./edit-types";

/** The name of each kept content, by its work ("Box of Rain"); the editor's labels use the same names (HSA-538). */
export const contentNames = (rows: readonly ContentRow[]) =>
  itemNamesByKey(
    rows.filter((row) => !row.removed),
    (row) => row.workLabel,
    "work",
  );

/** The name of each kept creator, by its saved name (`saved`), so a label does not change while the name is typed. */
export const creatorNames = (rows: readonly CreatorRow[], saved: readonly CreatorRow[]) => {
  const stored = new Map(saved.map((row) => [row.key, row.name]));
  return itemNamesByKey(
    rows.filter((row) => !row.removed),
    (row) => stored.get(row.key) ?? "",
    "creator",
  );
};

/**
 * The edits that turn the stored source (`base`) into the form's draft: one `update` of the source,
 * and a create, update or delete for each content row and creator. The edits have the shape of the
 * shared save (docs/CONVENTIONS.md, section 12). A source linked to Zotero (`linked`) never sends
 * its title, date or creators: Zotero gives them (save rule 22, which also refuses them in the
 * save). Pure: no database, no React.
 */

/**
 * The draft as the form shows it: only an album has an address box (item 208), so for any other
 * kind an address typed before the kind changed is dropped, and the save is not asked to take it.
 */
export const withShownSlug = (base: SourceDraft, draft: SourceDraft, album: boolean): SourceDraft =>
  album ? draft : { ...draft, fields: { ...draft.fields, slug: base.fields.slug } };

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
  // The site owns the title, a linked source's too (item 205); Zotero gives a linked source's date.
  const own = linked ? { title: fields.title.trim() } : { title: fields.title.trim(), ...dateParts(draft.date, problems, "Date of the source") };
  if (fields.title.trim() === "") problems.push("Enter the title.");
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
  const names = contentNames(draft.contents);
  const values = (row: ContentRow): Record<string, unknown> | null => {
    if (row.workId === null) {
      problems.push("Every content needs a work.");
      return null;
    }
    const name = names.get(row.key) ?? itemName(row.workLabel, "work");
    const versionId = whole(row.versionId, problems, `The version of ${name}`);
    const position = whole(row.position, problems, `The order of ${name}`);
    // A new work (a negative ID) sends the `ref` of its create (HSA-515).
    return sourceWorkColumns({ sourceId, workId: workValue(row.workId), versionId, place: row.place }, position);
  };
  return rowEdits("SourceWork", draft.contents, base.contents, values, true);
}

const creatorValues = (row: CreatorRow) => ({ name: row.name.trim(), creatorType: row.creatorType.trim(), personId: row.personId });

/**
 * The draft's order is the stored order (HSA-511). A creator has no version number, but the save
 * updates it in place (`isChangeable`), so its ID and the change history stay. The position is
 * unique in the source, so a new or moved creator takes a position after every stored one: from
 * the first creator that is new or moved, every creator after it moves to the end too. No write
 * ever takes a stored position, so the writes and their undo never clash. A creator that keeps its
 * values and its place is not written. A creator of a linked source is never written.
 */
function creatorEdits(sourceId: number, base: SourceDraft, draft: SourceDraft, problems: string[]): Edit[] {
  let next = Math.max(0, ...base.creators.map((row) => row.position)) + 1;
  const baseOf = new Map(base.creators.map((row) => [row.key, row]));
  const edits: Edit[] = [];
  /** The position of the last creator that stays where it is stored. */
  let last = Number.NEGATIVE_INFINITY;
  /** True once a creator went to the end: every creator after it follows, so the order holds. */
  let tail = false;
  for (const row of draft.creators) {
    const old = baseOf.get(row.key);
    if (row.removed) {
      if (old) edits.push({ op: "delete", type: "SourceCreator", id: old.id as number });
      continue;
    }
    const values = creatorValues(row);
    const checkBlank = () => (values.name === "" || values.creatorType === "") && problems.push("Every creator needs a name and a type.");
    if (!old) {
      checkBlank();
      edits.push({ op: "create", type: "SourceCreator", fields: { sourceId, position: next++, ...values } });
      tail = true;
      continue;
    }
    const was = creatorValues(old);
    const fields: Record<string, unknown> = Object.fromEntries(Object.entries(values).filter(([name, value]) => value !== was[name as keyof typeof was]));
    if (tail || old.position < last) {
      fields.position = next++;
      tail = true;
    } else last = old.position;
    if (Object.keys(fields).length === 0) continue;
    checkBlank();
    edits.push({ op: "update", type: "SourceCreator", id: old.id as number, fields });
  }
  return edits;
}

/**
 * Every edit of one save. The new works the contents name are made first, with `newWorkKindId`
 * (HSA-515): a removed content makes none.
 */
export function buildSourceEdits(sourceId: number, rev: number, linked: boolean, base: SourceDraft, draft: SourceDraft, newWorkKindId: number | null = null): BuiltEdits {
  const problems: string[] = [];
  const fields = changedFields(sourceValues(draft, linked, problems), sourceValues(base, linked, []));
  // Only a changed text is checked, so a stored text over the cap never blocks the source's other saves.
  if (typeof fields.extractedText === "string" && fields.extractedText.length > SOURCE_TEXT_MAX) problems.push(SOURCE_TEXT_TOO_LONG);
  const source: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Source", id: sourceId, rev, fields }];
  const creators = linked ? [] : creatorEdits(sourceId, base, draft, problems);
  const works = newWorkEdits(draft.contents, newWorkKindId, problems);
  const edits = [...works, ...source, ...contentEdits(sourceId, base, draft, problems), ...creators, ...panelEdits(sourceId, base, draft, problems)];
  return { edits, problems: [...new Set(problems)] };
}
