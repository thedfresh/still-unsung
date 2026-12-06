import type { PrismaClient } from "@/generated/prisma/client";
import { readRecordPanels } from "@/lib/data/records/record-panels";
import type { EditChoice, EditPanel } from "@/lib/shows/edit-types";

/**
 * The record panels of the show editor (HSA-337): the notes, mentions, outside links and
 * citations (HSA-230) of the show, its sets and its segments. Each bill row, lineup entry and
 * singer entry has a full panel too (HSA-352); its citations are on its own record, where the
 * Sources view reads them (HSA-346). The saved changes are not read here: the History tab reads
 * them when it opens (HSA-357). The shared reader `readRecordPanels` reads the panels in a fixed
 * number of queries, whatever the number of records.
 */

/** The entries of the show, by ID: its bill rows, its lineup entries (show, set and segment level) and its singer entries of a whole song. */
export interface EntryRows {
  bill: number[];
  lineup: number[];
  vocals: number[];
  /** The show's recordings (HSA-360): each has a panel, with its outside IDs. */
  recordings?: number[];
  /** HSA-372: each passage covered (`pe-<id>`) and each rendition (`rd-<id>`) of the show's rows. */
  portion?: number[];
  renditions?: number[];
}

/**
 * The panel of every record of a show: the show itself, each set, each segment, and each entry
 * under the key of its row in the draft: a bill row (`bill-<id>`), a lineup entry (`lu-<id>`)
 * and a singer entry (`vo-<id>`); and each recording (`rec-<id>`, HSA-360).
 */
export async function readPanels(
  db: PrismaClient,
  showId: number,
  setIds: number[],
  segmentIds: number[],
  rows: EntryRows = { bill: [], lineup: [], vocals: [] },
): Promise<{ panels: Record<string, EditPanel>; referenceKinds: EditChoice[] }> {
  const keyOf = new Map<number, string>([
    [showId, "show"],
    ...setIds.map((id) => [id, `set-${id}`] as const),
    ...segmentIds.map((id) => [id, `seg-${id}`] as const),
    ...rows.bill.map((id) => [id, `bill-${id}`] as const),
    ...rows.lineup.map((id) => [id, `lu-${id}`] as const),
    ...rows.vocals.map((id) => [id, `vo-${id}`] as const),
    ...(rows.recordings ?? []).map((id) => [id, `rec-${id}`] as const),
    ...(rows.portion ?? []).map((id) => [id, `pe-${id}`] as const),
    ...(rows.renditions ?? []).map((id) => [id, `rd-${id}`] as const),
  ]);
  return readRecordPanels(db, keyOf, [], showId);
}
