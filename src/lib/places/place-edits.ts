import { changedFields, rowEdits, type BuiltEdits } from "@/lib/records/edit-values";
import { slugValue } from "@/lib/records/slug-edit";
import { uniquePositions } from "@/lib/order/list-positions";
import { citationEdits, noteEdits, panelValues } from "@/lib/records/panel-edits";
import { newFieldEdits, panelEdits } from "@/lib/records/record-edits";
import { recordValue } from "@/lib/records/new-records";
import type { Edit } from "@/lib/shows/edit-edits";
import { mainPlaceName } from "@/lib/data/labels/main-place-name";
import { MAIN_NAME_WORDS, mainNameChangeWords, mainNameRemoveWords, nameInUseWords } from "@/lib/data/wording/places";
import type { PlaceDraft, PlaceNameUse } from "./edit-types";

/**
 * The edits that turn the stored place (`base`) into the form's draft: one `update` of the place
 * (its kind and the place it sits inside) and a create, update or delete for each name, then the
 * notes and citations of each stored name (a name is its own record). The names keep their order
 * as positions (`uniquePositions`: a reorder never lands on a position another name holds). A
 * removed name goes with what hangs from it (`withParts`). The edits have the shape of the shared save (docs/CONVENTIONS.md, section 12). A place that would sit
 * inside itself is refused by the shared save (rule 19), not here. Pure: no database, no React.
 */

function placeValues(draft: PlaceDraft, problems: string[] = []): Record<string, unknown> {
  const { fields } = draft;
  return {
    ...slugValue(fields, problems),
    placeKindId: fields.placeKindId === "" ? null : Number(fields.placeKindId),
    parentId: recordValue("place", draft.parentId),
    mainNameId: draft.mainNameId,
    ...panelValues(fields),
  };
}

/** Why the main-name mark cannot be saved (item 194); null when it can. The mark is on a stored name that stays. */
function mainNameProblem(draft: PlaceDraft): string | null {
  if (draft.mainNameId === null) return null;
  const row = draft.names.find((n) => n.id === draft.mainNameId);
  if (!row) return MAIN_NAME_WORDS.notOwn;
  return row.removed ? mainNameRemoveWords(row.name.trim()) : null;
}

/** Every edit of one save. */
export function buildPlaceEdits(placeId: number, rev: number, base: PlaceDraft, draft: PlaceDraft, uses: readonly PlaceNameUse[] = []): BuiltEdits {
  const problems: string[] = [];
  const notes: string[] = [];
  const fields = changedFields(placeValues(draft, problems), placeValues(base));
  const place: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Place", id: placeId, rev, fields }];
  const kept = draft.names.filter((row) => !row.removed);
  if (kept.length === 0) problems.push("A place keeps at least one name.");
  if (kept.some((row) => row.name.trim() === "")) problems.push("Enter each name, or remove the empty one.");
  // The order is the order of the list: the stored position of each name comes from `uniquePositions`.
  const positions = uniquePositions(base.names, kept);
  const ordered = draft.names.map((row) => ({ ...row, position: positions.get(row.key) ?? row.position }));
  const names = rowEdits("PlaceName", ordered, base.names, (row) => ({ placeId, name: row.name.trim(), position: row.position }), true)
    // A removed name goes with its notes and citations: one delete that takes its parts.
    .map((edit): Edit => (edit.op === "delete" ? { ...edit, withParts: true } : edit));
  const baseOf = new Map(base.names.map((row) => [row.key, row]));
  // A name that shows use, or that holds an outside ID or a mention, stays: its delete would take them (`uses` is by name).
  for (const row of draft.names.filter((n) => n.removed && n.id !== null)) {
    const use = uses.find((u) => u.nameId === row.id);
    const words = use && nameInUseWords(baseOf.get(row.key)?.name ?? row.name, use);
    if (words) problems.push(words);
  }
  const markProblem = mainNameProblem(draft);
  if (markProblem) problems.push(markProblem);
  // A show with no name of its own shows the main name: say what a new main name does to them.
  const was = mainPlaceName(base.names, base.mainNameId);
  const now = mainPlaceName(kept, draft.mainNameId);
  const unnamed = uses.find((u) => u.nameId === was?.id)?.unnamed ?? 0;
  const change = was && now && was.key !== now.key ? mainNameChangeWords(unnamed, was.name, now.name.trim()) : null;
  if (change) notes.push(change);
  const parts = kept.flatMap((row) => {
    const old = baseOf.get(row.key);
    return row.id === null || !old ? [] : [...noteEdits(row.id, old, row, problems), ...citationEdits(row.id, old, row, problems)];
  });
  // A new place of "Inside" is made first, in the same save (HSA-515); a cleared field makes none.
  const parent = newFieldEdits("place", draft.parentId, draft.parentLabel);
  return { edits: [...parent, ...place, ...names, ...parts, ...panelEdits(placeId, base, draft, problems, kept.map((row) => row.citations))], problems: [...new Set(problems)], ...(notes.length === 0 ? {} : { notes }) };
}
