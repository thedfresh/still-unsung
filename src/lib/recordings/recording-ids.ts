// A recording's outside IDs that its Details edit (HSA-553): the Live Music Archive item, the etree
// ID, and the ID of a video at Vimeo or YouTube. They are the recording's ExternalId rows (item 50), the same rows its ⋯ panel lists.
import type { DraftPanel } from "@/lib/records/record-panel";
import type { Choice, ExternalIdRow } from "@/lib/records/edit-types";
import { ARCHIVE_LINK_SYSTEM, ETREE_LINK_SYSTEM, VIMEO_LINK_SYSTEM, YOUTUBE_LINK_SYSTEM } from "./archive-links";

/** The fields in a recording's Details: the field's label, and the link system it writes. */
export const RECORDING_ID_FIELDS = [
  { label: "Live Music Archive ID", system: ARCHIVE_LINK_SYSTEM },
  { label: "etree ID", system: ETREE_LINK_SYSTEM },
  { label: "Vimeo ID", system: VIMEO_LINK_SYSTEM },
  { label: "YouTube ID", system: YOUTUBE_LINK_SYSTEM },
] as const;

/** The whole web addresses of a public video, by link system, each with the ID as its first group. */
const VIDEO_ADDRESSES: Readonly<Record<string, readonly RegExp[]>> = {
  [VIMEO_LINK_SYSTEM]: [
    /^(?:https?:\/\/)?(?:www\.)?vimeo\.com\/(?:channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d+)\/?(?:[?#].*)?$/i,
    // An "h=" is the code of an unlisted video: its link does not work with the ID alone.
    /^(?:https?:\/\/)?player\.vimeo\.com\/video\/(\d+)\/?(?!.*[?&]h=)(?:[?#].*)?$/i,
  ],
  [YOUTUBE_LINK_SYSTEM]: [
    /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{11})(?:[&#].*)?$/i,
    /^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(?:live|shorts|embed)\/([\w-]{11})\/?(?:[?#].*)?$/i,
    /^(?:https?:\/\/)?youtu\.be\/([\w-]{11})\/?(?:[?#].*)?$/i,
  ],
};

/** The ID in a video address of the field's own link system. Any other text comes back as it is. */
export function idFromAddress(system: string, typed: string): string {
  const text = typed.trim();
  for (const address of VIDEO_ADDRESSES[system] ?? []) {
    const id = address.exec(text)?.[1];
    if (id) return id;
  }
  return typed;
}

/** The fields whose link system is in the list, each with the system's ID. */
export function recordingIdFields(systems: readonly Choice[]): Array<{ label: string; system: string; linkSystemId: number }> {
  return RECORDING_ID_FIELDS.flatMap((field) => {
    const system = systems.find((s) => s.label === field.system);
    return system ? [{ label: field.label, system: field.system, linkSystemId: system.id }] : [];
  });
}

/**
 * The row a field is pinned to: the first row of the system in the list, removed or not. A second
 * row (a 24-bit copy) stays in the panel's list. Removed rows count, so emptying the field and
 * typing again act on the same row. The field never moves to the second row.
 */
const pinnedRow = (panel: DraftPanel, linkSystemId: number): ExternalIdRow | undefined => (panel.externalIds ?? []).find((row) => row.linkSystemId === linkSystemId);

/** The value a field shows: its row's value, or "" when the row is removed or the recording has none. */
export function recordingIdValue(panel: DraftPanel | undefined, linkSystemId: number): string {
  const pinned = panel ? pinnedRow(panel, linkSystemId) : undefined;
  return pinned && !pinned.removed ? pinned.value : "";
}

/**
 * The panel after a field is typed in. A value patches the pinned row and takes it back if it was
 * removed; with no row it adds a new row. An empty field removes the pinned row: a new row leaves
 * the list, a stored row is marked for deletion. `newKey` makes the key of a new row.
 */
export function setRecordingId(panel: DraftPanel, linkSystemId: number, value: string, newKey: () => string): DraftPanel {
  const rows = panel.externalIds ?? [];
  const pinned = pinnedRow(panel, linkSystemId);
  const empty = value.trim() === "";
  if (!pinned) return empty ? panel : { ...panel, externalIds: [...rows, { key: newKey(), id: null, rev: 0, linkSystemId, value, removed: false }] };
  if (!empty) return { ...panel, externalIds: rows.map((row) => (row.key === pinned.key ? { ...row, value, removed: false } : row)) };
  if (pinned.id === null) return { ...panel, externalIds: rows.filter((row) => row.key !== pinned.key) };
  return { ...panel, externalIds: rows.map((row) => (row.key === pinned.key ? { ...row, removed: true } : row)) };
}
