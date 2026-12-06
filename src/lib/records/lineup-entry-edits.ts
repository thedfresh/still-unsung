import type { Edit } from "@/lib/changes/draft-change";
import { instrumentEdits, type InstrumentPick } from "./instrument-edits";

/**
 * The edits of one lineup entry with its instruments (a band member, a show or set exception).
 * The band editor and the show draft both call these. `fields` hold the columns the form edits.
 * Pure: no database, no React.
 */

/** A new entry and its instruments save together: the instruments hang from the entry's `ref`. */
export function entryCreateEdits(ref: string, fields: Record<string, unknown>, instruments: InstrumentPick[]): Edit[] {
  return [{ op: "create", type: "LineupEntry", ref, fields }, ...instrumentEdits("LineupInstrument", "lineupEntryId", { ref }, [], instruments)];
}

/** An update of the changed columns (none: no update) and the instruments that differ. */
export function entryUpdateEdits(id: number, rev: number, changed: Record<string, unknown>, base: InstrumentPick[], draft: InstrumentPick[]): Edit[] {
  const update: Edit[] = Object.keys(changed).length > 0 ? [{ op: "update", type: "LineupEntry", id, rev, fields: changed }] : [];
  return [...update, ...instrumentEdits("LineupInstrument", "lineupEntryId", id, base, draft)];
}

/** A removed entry goes with its instruments. */
export function entryDeleteEdits(id: number, rev: number, base: InstrumentPick[]): Edit[] {
  return [...instrumentEdits("LineupInstrument", "lineupEntryId", id, base, []), { op: "delete", type: "LineupEntry", id, rev }];
}
