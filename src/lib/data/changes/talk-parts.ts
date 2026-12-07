import { isTalkSegment, TALK_VALUES } from "@/lib/counting/talk";
import type { ParsedEdit } from "@/lib/validation/content";
import { bareLabel, cutText } from "@/lib/changes/labels";
import type { PreviewItem } from "@/lib/changes/preview-format";
import { readRow, setRowOf, type Tx } from "@/lib/data/changes/rows";

/** The fields whose change can make a segment talk, or give talk an extent or a portion note. */
const TALK_INPUTS = ["delivery", "workId", ...Object.keys(TALK_VALUES)];

/**
 * A talk segment (`isTalkSegment`) keeps no extent and no portion note (item 37). The show editor
 * never sends them; the save clears them on every path, so an MCP write stores the same row
 * (HSA-344). An update reads the stored segment only when it sends one of the four fields, and
 * then also clears what the stored row still holds. An undo never calls it: it restores exactly.
 */
export async function clearTalkParts(tx: Tx, edit: ParsedEdit, values: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (edit.type !== "Segment") return values;
  if (edit.op === "update" && !TALK_INPUTS.some((field) => field in values)) return values;
  const stored = edit.op === "update" && edit.id !== undefined ? await readRow(tx, "Segment", edit.id) : null;
  // A new segment leaves out what it does not know: no delivery and no work.
  const segment = { delivery: null, workId: null, ...stored, ...values };
  if (!isTalkSegment(segment)) return values;
  const cleared = Object.entries(TALK_VALUES).filter(([field, value]) => (field in values || stored !== null) && segment[field as keyof typeof segment] !== value);
  return cleared.length === 0 ? values : { ...values, ...Object.fromEntries(cleared) };
}

const TALK_FIELD_WORDS: Record<string, string> = { extent: "extent", portionNote: "portion note" };

/**
 * HSA-348: the preview says when the save dropped an extent or a portion note that an edit sent
 * for talk, so the agent and the user see why the stored row differs from the call. The note names
 * the segment by its show and set, not by the index of the edit.
 */
export async function talkNotes(
  tx: Tx,
  edits: ParsedEdit[],
  items: Array<{ index: number; type: string; after: Record<string, unknown> | null }>,
  described: PreviewItem[],
): Promise<string[]> {
  const notes: string[] = [];
  for (const [at, item] of items.entries()) {
    const edit = edits[item.index];
    if (item.type !== "Segment" || !edit || edit.op === "delete" || !item.after) continue;
    const after = item.after;
    const dropped = Object.keys(TALK_VALUES).filter((field) => field in edit.fields && edit.fields[field] !== after[field]);
    if (dropped.length === 0) continue;
    const sent = dropped.map((field) => `the ${TALK_FIELD_WORDS[field]} "${String(edit.fields[field])}"`).join(" and ");
    const place = await placeOfSegment(tx, after, described[at]);
    notes.push(`${place}the segment is talk (spoken, with no work), which keeps no extent or portion note. The save drops ${sent}.`);
  }
  return notes;
}

/** "Set 1 of the show 1990-01-01, Test Hall, " for a segment, or "" when its set is unknown. */
async function placeOfSegment(tx: Tx, segment: Record<string, unknown>, described: PreviewItem | undefined): Promise<string> {
  const set = typeof segment.setId === "number" ? await setRowOf(tx, segment.setId) : null;
  const where = typeof set?.position === "number" ? `Set ${set.position}` : "The set";
  const show = described?.parent?.type === "Show" ? `the show ${bareLabel("Show", described.parent.label)}` : "its show";
  const named = typeof segment.summary === "string" && segment.summary.trim() !== "" ? ` "${cutText(segment.summary.replace(/\s+/g, " ").trim(), 40)}"` : "";
  return `${where} of ${show}${named ? `, the segment${named}` : ""}: `;
}
