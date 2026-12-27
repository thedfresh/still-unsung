/**
 * The words of the MCP tool `list_changes`: one line for each change, and the detail of one
 * change (its line, then its readout). The readout itself is worded in `readout.ts`, never here.
 * Pure: no database.
 */

import { utcMinute } from "@/lib/dates/utc-minute";

export interface ChangeLine {
  id: number;
  /** `applied`, `undone` or `pending` (an open preview). */
  state: "applied" | "undone" | "pending";
  /** The counts sentence of the change, for example "Added 2 segments to 1 show." */
  counts: string;
  who: string | null;
  evidence: string;
  /** The time the change was applied, or for a pending preview the time it was made. */
  at: Date;
  /** The change this one undid, or null. */
  undoes: number | null;
  /** Whether the change is marked for the public list of recent changes. Not given for a pending preview. */
  listed?: boolean;
  /** The names of the shows the change touched. Not given for a pending preview. */
  shows?: string[];
}

/** A line names this many shows; it counts the rest. */
export const MAX_SHOWS_ON_LINE = 5;

function showsText(shows: string[]): string {
  if (shows.length === 0) return "";
  const named = shows.slice(0, MAX_SHOWS_ON_LINE).join("; ");
  const rest = shows.length - MAX_SHOWS_ON_LINE;
  return ` Shows: ${named}${rest > 0 ? `; and ${rest} more` : ""}.`;
}

export function changeLineText(line: ChangeLine): string {
  const listed = line.listed === undefined ? "" : ` Listed in recent changes: ${line.listed ? "yes" : "no"}.`;
  const undoes = line.undoes === null ? "" : ` It undid change ${line.undoes}.`;
  return `Change ${line.id} (${line.state}, ${utcMinute(line.at)}, by ${line.who ?? "unknown"}): ${line.counts} Evidence: ${line.evidence}.${listed}${showsText(line.shows ?? [])}${undoes}`;
}

/**
 * The detail of one change: its line, then its readout, cut at `max` characters. The cut falls at
 * the end of a line, so no line and no character is split. A cut readout ends with a note that
 * says how much is missing.
 */
export function changeDetailText(line: ChangeLine, readout: string, max: number): string {
  if (readout.length <= max) return `${changeLineText(line)}\n${readout}`;
  const lineEnd = readout.lastIndexOf("\n", max);
  const kept = readout.slice(0, lineEnd === -1 ? 0 : lineEnd);
  const note = `(Cut here: ${readout.length - kept.length} more characters. The admin Changes page has the whole readout.)`;
  return [changeLineText(line), kept, note].filter((part) => part !== "").join("\n");
}

/**
 * Share `total` characters among readouts of these lengths. A short readout takes only what it
 * needs, and the long ones share the rest evenly: one long change beside two short ones is not
 * cut at a third.
 */
export function shareChars(lengths: number[], total: number): number[] {
  const shares = lengths.map(() => 0);
  let left = total;
  // Shortest first: what a short readout does not use goes to the ones after it.
  const order = lengths.map((_, index) => index).sort((a, b) => lengths[a] - lengths[b]);
  order.forEach((index, done) => {
    shares[index] = Math.min(lengths[index], Math.floor(left / (order.length - done)));
    left -= shares[index];
  });
  return shares;
}

/** The last line of a list that has more than one page. */
export function pageNoteText(page: number, pages: number, total: number): string {
  return `Page ${page} of ${pages}: ${total} changes in all.${page < pages ? ` Give "page": ${page + 1} for the next ones.` : ""}`;
}
