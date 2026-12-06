import { changedFields, rowEdits, type BuiltEdits } from "@/lib/records/edit-values";
import { uniquePositions } from "@/lib/order/list-positions";
import { citationEdits, noteEdits, panelEdits, panelValues } from "@/lib/records/panel-edits";
import type { Edit } from "@/lib/shows/edit-edits";
import type { PlaceDraft } from "./edit-types";

/**
 * The edits that turn the stored place (`base`) into the form's draft: one `update` of the place
 * (its kind and the place it sits inside) and a create, update or delete for each name, then the
 * notes and citations of each stored name (a name is its own record). The names keep their order
 * as positions (`uniquePositions`: a reorder never lands on a position another name holds). A
 * removed name goes with what hangs from it (`withParts`). The edits have the shape of the shared save (docs/CONVENTIONS.md, section 12). A place that would sit
 * inside itself is refused by the shared save (rule 19), not here. Pure: no database, no React.
 */

function placeValues(draft: PlaceDraft): Record<string, unknown> {
  const { fields } = draft;
  return { placeKindId: fields.placeKindId === "" ? null : Number(fields.placeKindId), parentId: draft.parentId, ...panelValues(fields) };
}

/** Every edit of one save. */
export function buildPlaceEdits(placeId: number, rev: number, base: PlaceDraft, draft: PlaceDraft): BuiltEdits {
  const problems: string[] = [];
  const fields = changedFields(placeValues(draft), placeValues(base));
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
  const parts = kept.flatMap((row) => {
    const old = baseOf.get(row.key);
    return row.id === null || !old ? [] : [...noteEdits(row.id, old, row, problems), ...citationEdits(row.id, old, row, problems)];
  });
  return { edits: [...place, ...names, ...parts, ...panelEdits(placeId, base, draft, problems)], problems: [...new Set(problems)] };
}
