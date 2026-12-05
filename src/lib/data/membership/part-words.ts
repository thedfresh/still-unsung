import { partVocalWords } from "@/lib/data/wording";
import { isShown, type Shown } from "@/lib/data/visibility";
import { isWholeRow } from "@/lib/membership/singers";

/** A vocal entry as the queries read it: the scope, with the passage's own public flag. */
interface VocalRow {
  role: string;
  scopeNote: string | null;
  passageId: number | null;
  passage: { id: number; label: string; role: "VERSE" | "CHORUS" | "REFRAIN" | "BRIDGE" | "OTHER" | null; entity: Shown["entity"] } | null;
}

/**
 * The part a vocal entry covers, in words ("lead on the bridge"), or null for an entry of the whole
 * row. The setlist row and a person's "sang" list both use it. A passage that is not public reads
 * as such; the passage's version wording is not read here, so a code reads as its role.
 */
export function partWordsOfVocal(vocal: VocalRow): string | null {
  if (isWholeRow(vocal)) return null;
  const passage = vocal.passage ? { id: vocal.passage.id, label: isShown(vocal.passage) ? vocal.passage.label : null, role: vocal.passage.role, shownWording: null } : null;
  return partVocalWords({ role: vocal.role, passage, scopeNote: vocal.scopeNote });
}
