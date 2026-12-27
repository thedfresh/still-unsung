import { changeDetailText, shareChars, type ChangeLine } from "@/lib/changes/line-text";
import { changesetsById, isListed, listChangesets, type AppliedRange, type ChangesetRow } from "@/lib/data/changes/list";
import { listPendingPreviews } from "@/lib/data/changes/pending";
import { countsOfSummary } from "@/lib/data/changes/preview";
import { pageCount } from "@/lib/lists/pages";

/**
 * What the MCP tool `list_changes` gives (the changes module's `recent` and `pending`): one line
 * for each change, and the detail of a few changes named by ID. The lines and the detail come
 * from the same rows as the Changes page (`listChangesets`), so the readout is the same text.
 */

/** The most lines one call gives. */
export const MAX_CHANGE_LINES = 50;
/** The most changes one call gives the detail of. */
export const MAX_DETAIL_CHANGES = 5;
/** The most characters of readout one call gives, shared by the changes it names (`shareChars`). */
export const MAX_DETAIL_CHARS = 40_000;

function lineOf(row: ChangesetRow): ChangeLine {
  return {
    id: row.id,
    state: row.status === "UNDONE" ? "undone" : "applied",
    counts: countsOfSummary(row.summary),
    who: row.userEmail,
    evidence: row.evidence,
    at: row.appliedAt ?? row.createdAt,
    undoes: row.undoesId,
    listed: isListed(row),
    shows: row.shows.map((show) => show.label),
  };
}

export interface ChangeLinePage {
  lines: ChangeLine[];
  total: number;
  page: number;
  pages: number;
}

/**
 * One page of the applied (and undone) changes, newest first. `range` keeps only the changes
 * applied inside it. A page past the end gives the last page.
 */
export async function changeLinePage(options: { limit?: number; page?: number; range?: AppliedRange } = {}): Promise<ChangeLinePage> {
  const size = Math.min(Math.max(options.limit ?? 20, 1), MAX_CHANGE_LINES);
  const { changes, total, page } = await listChangesets(options.page ?? 1, size, options.range);
  return { lines: changes.map(lineOf), total, page, pages: pageCount(total, size) };
}

/** The latest applied (and undone) changes, newest first. */
export async function recentChanges(limit = 20): Promise<ChangeLine[]> {
  return (await changeLinePage({ limit })).lines;
}

/**
 * The detail of the changes with these IDs, in the order asked: each one's line and its readout,
 * the text the Changes page shows. Only an applied or undone change has detail: a preview that
 * was not applied (open, expired or discarded) and an unknown ID each get one line that says so.
 */
export async function changeDetails(ids: number[]): Promise<string[]> {
  const asked = [...new Set(ids)].slice(0, MAX_DETAIL_CHANGES);
  const found = new Map((await changesetsById(asked)).map((row) => [row.id, row]));
  const applied = asked.flatMap((id) => {
    const row = found.get(id);
    return row && row.status !== "PREVIEWED" ? [row] : [];
  });
  const shares = shareChars(applied.map((row) => row.readout.length), MAX_DETAIL_CHARS);
  const detail = new Map(applied.map((row, index) => [row.id, changeDetailText(lineOf(row), row.readout, shares[index])]));
  return asked.map((id) => {
    if (!found.has(id)) return `No change ${id}.`;
    return detail.get(id) ?? `Change ${id} is a preview that was not applied. It has no detail here.`;
  });
}

/** The open previews, newest first (the pending list of the admin). */
export async function pendingChanges(limit = 20): Promise<ChangeLine[]> {
  const lines = await listPendingPreviews();
  return lines.slice(0, Math.min(Math.max(limit, 1), MAX_CHANGE_LINES)).map((line) => ({
    id: line.id,
    state: "pending",
    counts: line.counts,
    who: line.userEmail,
    evidence: line.evidence,
    at: line.createdAt,
    undoes: null,
  }));
}
