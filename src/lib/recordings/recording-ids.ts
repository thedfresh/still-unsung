// A recording's two outside IDs that its Details edit (HSA-553): the Live Music Archive item and
// the etree ID. They are the recording's ExternalId rows (item 50), the same rows its ⋯ panel lists.
import type { DraftPanel } from "@/lib/records/record-panel";
import type { Choice, ExternalIdRow } from "@/lib/records/edit-types";
import { ARCHIVE_LINK_SYSTEM, ETREE_LINK_SYSTEM } from "./archive-links";

/** The fields in a recording's Details: the field's label, and the link system it writes. */
export const RECORDING_ID_FIELDS = [
  { label: "Live Music Archive ID", system: ARCHIVE_LINK_SYSTEM },
  { label: "etree ID", system: ETREE_LINK_SYSTEM },
] as const;

/** The fields whose link system is in the list, each with the system's ID. */
export function recordingIdFields(systems: readonly Choice[]): Array<{ label: string; linkSystemId: number }> {
  return RECORDING_ID_FIELDS.flatMap((field) => {
    const system = systems.find((s) => s.label === field.system);
    return system ? [{ label: field.label, linkSystemId: system.id }] : [];
  });
}

/** The row a field shows: the first kept row of the system, else null. A second row (a 24-bit copy) stays in the panel's list. */
const shownRow = (panel: DraftPanel, linkSystemId: number): ExternalIdRow | undefined => (panel.externalIds ?? []).find((row) => row.linkSystemId === linkSystemId && !row.removed);

/** The value a field shows: its row's value, or "" when the recording has none. */
export function recordingIdValue(panel: DraftPanel | undefined, linkSystemId: number): string {
  return panel ? (shownRow(panel, linkSystemId)?.value ?? "") : "";
}

/**
 * The panel after a field is typed in. A value patches the shown row; with no row it takes back a
 * removed stored row of the system, or adds a new row. An empty field removes the row: a new row
 * leaves the list, a stored row is marked for deletion. `newKey` makes the key of a new row.
 */
export function setRecordingId(panel: DraftPanel, linkSystemId: number, value: string, newKey: () => string): DraftPanel {
  const rows = panel.externalIds ?? [];
  const shown = shownRow(panel, linkSystemId);
  const empty = value.trim() === "";
  if (shown) {
    if (!empty) return { ...panel, externalIds: rows.map((row) => (row.key === shown.key ? { ...row, value } : row)) };
    return { ...panel, externalIds: shown.id === null ? rows.filter((row) => row.key !== shown.key) : rows.map((row) => (row.key === shown.key ? { ...row, removed: true } : row)) };
  }
  if (empty) return panel;
  const removed = rows.find((row) => row.linkSystemId === linkSystemId && row.removed);
  if (removed) return { ...panel, externalIds: rows.map((row) => (row.key === removed.key ? { ...row, value, removed: false } : row)) };
  return { ...panel, externalIds: [...rows, { key: newKey(), id: null, rev: 0, linkSystemId, value, removed: false }] };
}
