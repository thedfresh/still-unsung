import { checkUndoAction } from "@/app/admin/(frame)/changes/undo-action";

/** Why the one undo function refuses a change now, in plain words; null when the undo can go ahead. */
export async function undoRefusals(changesetId: number): Promise<string[] | null> {
  const result = await checkUndoAction({ changesetId });
  const messages = result.ok ? result.data : [result.error.message];
  return messages.length > 0 ? messages : null;
}
