import type { Edit } from "@/lib/changes/draft-change";

/**
 * Instruments are detail rows with no record of their own and no `rev`: a person's default
 * instruments (`PersonInstrument`) and the instruments of a band member (`LineupInstrument`). The
 * form holds each as a list of picks; this builds the creates and deletes that turn the stored
 * list into the picked one. Pure: no database, no React.
 */

/** One picked instrument. `id` is the stored row, or null for a new pick. */
export interface InstrumentPick {
  instrumentId: number;
  id: number | null;
}

/** `parent` is the parent's ID, or `{ ref }` when the parent is created in the same save. */
export function instrumentEdits(type: "PersonInstrument" | "LineupInstrument", parentField: string, parent: number | { ref: string }, base: InstrumentPick[], draft: InstrumentPick[]): Edit[] {
  const kept = new Set(draft.map((pick) => pick.instrumentId));
  const had = new Set(base.map((pick) => pick.instrumentId));
  return [
    ...draft.filter((pick) => !had.has(pick.instrumentId)).map((pick): Edit => ({ op: "create", type, fields: { [parentField]: parent, instrumentId: pick.instrumentId } })),
    ...base.filter((pick) => !kept.has(pick.instrumentId)).map((pick): Edit => ({ op: "delete", type, id: pick.id as number })),
  ];
}

/** Add or drop one instrument from a list of picks. A pick that was stored keeps its row. */
export function togglePick(picks: InstrumentPick[], stored: InstrumentPick[], instrumentId: number, on: boolean): InstrumentPick[] {
  if (!on) return picks.filter((pick) => pick.instrumentId !== instrumentId);
  if (picks.some((pick) => pick.instrumentId === instrumentId)) return picks;
  return [...picks, stored.find((pick) => pick.instrumentId === instrumentId) ?? { instrumentId, id: null }];
}
