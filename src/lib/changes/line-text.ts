/**
 * One line for each change, in words, for the MCP tool `list_changes`. The full readout of a change
 * stays in `readout.ts`; this is only the short list. Pure: no database.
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
}

export function changeLineText(line: ChangeLine): string {
  const undoes = line.undoes === null ? "" : ` It undid change ${line.undoes}.`;
  return `Change ${line.id} (${line.state}, ${utcMinute(line.at)}, by ${line.who ?? "unknown"}): ${line.counts} Evidence: ${line.evidence}.${undoes}`;
}
