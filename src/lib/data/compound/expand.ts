import { AppError } from "@/lib/errors";
import type { Tx } from "@/lib/data/changes/rows";
import { deleteEdits, type RawEdit } from "@/lib/data/compound/delete";
import { versionInUseRefusal } from "@/lib/data/rules/lyrics-rules";
import { mergeEdits } from "@/lib/data/compound/merge";
import { placeNameInUseRefusal } from "@/lib/data/compound/place-name-uses";
import { showInUseRefusal } from "@/lib/data/compound/show-uses";
import { deletesFromEditor, recordInUseRefusal } from "@/lib/data/compound/record-uses";

/**
 * A delete in the shape of the MCP tool may ask for more than one record. `withParts: true` deletes
 * the record with everything that hangs from it (`deleteEdits`). `mergeInto: <id>` merges the record
 * into another of its kind (`mergeEdits`, admin only). The shared save expands these before it
 * checks anything, so the admin, the show editor and the MCP tools send one short edit, and the
 * stored plan, the preview and the apply hold the same long list: one change, one changeset.
 */
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** True for a delete that asks for an expansion. */
const asksToExpand = (edit: unknown): edit is Record<string, unknown> => isObject(edit) && edit.op === "delete" && (edit.withParts !== undefined || edit.mergeInto !== undefined);

/** Expand every compound delete of a list of edits, in place. Any other edit stays as it is; a bad shape is left for the parser. */
export async function expandEdits(tx: Tx, input: unknown, path: "MCP" | "ADMIN"): Promise<unknown> {
  if (!Array.isArray(input) || !input.some(asksToExpand)) return input;
  const delivered = new Set<string>();
  // A record the call deletes by itself (a mention an agent deletes before the work) is not deleted a second time by a walk.
  for (const edit of input) if (isObject(edit) && edit.op === "delete" && edit.withParts === undefined && edit.mergeInto === undefined) delivered.add(`${String(edit.type)}:${String(edit.id)}`);
  const roots = input.filter(asksToExpand).filter((edit) => edit.withParts === true && edit.mergeInto === undefined);
  for (const edit of input.filter(asksToExpand)) {
    if (edit.mergeInto !== undefined && path !== "ADMIN") throw new AppError("invalid_input", "There is no merge through the MCP tools. Ask the user to merge the records in the admin.");
    if (edit.mergeInto !== undefined && edit.withParts !== undefined) throw new AppError("invalid_input", "Use withParts or mergeInto in one delete, not both.");
    if (edit.withParts !== undefined && edit.withParts !== true) throw new AppError("invalid_input", "withParts is true or left out.");
    if (typeof edit.type !== "string" || !Number.isInteger(edit.id) || (edit.mergeInto !== undefined && !Number.isInteger(edit.mergeInto))) {
      throw new AppError("invalid_input", "A delete with withParts or mergeInto names a type and an id, and mergeInto an id.");
    }
  }
  // Rule 33: a version in use is not deleted with its places and variants, unless its work goes too.
  const workIds = new Set(input.filter((edit) => isObject(edit) && edit.op === "delete" && edit.type === "Work" && Number.isInteger(edit.id)).map((edit) => (edit as Record<string, unknown>).id as number));
  for (const edit of roots.filter((root) => root.type === "Version")) {
    const refusal = await versionInUseRefusal(tx, edit.id as number, workIds);
    if (refusal) throw new AppError("invalid_input", refusal);
  }
  // One walk for every root, so a note two deleted rows share goes once, with the last of them.
  // A record that the same call updates (a segment moved out of a set that is deleted) is not a part.
  const keep = input.filter((edit) => isObject(edit) && edit.op === "update" && typeof edit.type === "string" && Number.isInteger(edit.id)).map((edit) => ({ type: (edit as Record<string, unknown>).type as string, id: (edit as Record<string, unknown>).id as number }));
  const walked = roots.length === 0 ? [] : await deleteEdits(tx, roots.map((r) => ({ type: r.type as string, id: r.id as number, rev: r.rev as number | undefined })), keep);
  // Rule 36: a show is not deleted with its parts while a record outside it points at it.
  const gone = walked.map((edit) => ({ type: edit.type as string, id: edit.id as number }));
  for (const edit of roots.filter((root) => root.type === "Show")) {
    const refusal = await showInUseRefusal(tx, edit.id as number, gone);
    if (refusal) throw new AppError("invalid_input", refusal);
  }
  // A work, person, band, place or source is not deleted with its parts while a record outside the
  // delete points at it or at a part (HSA-402). A record the same call deletes does not block, nor
  // does a mention made on it. A record the same call updates blocks no more only if the update
  // moves the pointer off the record.
  const deleted = input.filter((edit) => isObject(edit) && edit.op === "delete" && typeof edit.type === "string" && Number.isInteger(edit.id)).map((edit) => ({ type: (edit as Record<string, unknown>).type as string, id: (edit as Record<string, unknown>).id as number }));
  const updates = input.filter((edit) => isObject(edit) && edit.op === "update" && typeof edit.type === "string" && Number.isInteger(edit.id)).map((edit) => ({ type: (edit as Record<string, unknown>).type as string, id: (edit as Record<string, unknown>).id as number, fields: (edit as Record<string, unknown>).fields }));
  for (const edit of roots.filter((root) => deletesFromEditor(root.type as string))) {
    const refusal = await recordInUseRefusal(tx, { type: edit.type as string, id: edit.id as number }, gone, { deleted, updates });
    if (refusal) throw new AppError("invalid_input", refusal);
  }
  // A place name is not deleted with its parts while a show uses it, or it holds an outside ID or a mention.
  for (const edit of roots.filter((root) => root.type === "PlaceName")) {
    const refusal = await placeNameInUseRefusal(tx, edit.id as number);
    if (refusal) throw new AppError("invalid_input", refusal);
  }
  const out: unknown[] = [];
  const emit = (edit: RawEdit) => {
    const key = `${String(edit.type)}:${String(edit.id)}`;
    if (edit.op === "delete" && delivered.has(key)) return;
    delivered.add(key);
    out.push(edit);
  };
  for (const edit of input) {
    if (!asksToExpand(edit)) {
      out.push(edit);
    } else if (edit.mergeInto !== undefined) {
      (await mergeEdits(tx, { type: edit.type as string, loserId: edit.id as number, loserRev: edit.rev as number | undefined, survivorId: edit.mergeInto as number })).forEach(emit);
    } else if (edit === roots[0]) {
      // The walk lists every root with its parts, parts first: put it all where the first root stood.
      walked.forEach(emit);
    }
  }
  return out;
}
