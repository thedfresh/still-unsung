import { isTalkSegment, TALK_VALUES } from "@/lib/counting/talk";
import type { ParsedEdit } from "@/lib/validation/content";
import { readRow, type Tx } from "@/lib/data/changes/rows";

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
