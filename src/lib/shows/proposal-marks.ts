import type { ChangeKind } from "@/lib/changes/draft-change";
import type { ProposedRecord } from "@/lib/data/changes/pending";
import type { DraftDoc } from "./draft";
import { allLineup } from "./draft-lineup";
import { allVocals } from "./draft-vocals";

/**
 * HSA-232: where an agent's proposal shows in the show editor. Each record the proposal writes
 * marks the line of the editor that shows it: the show's facts, a set, a row, a bill row, a
 * lineup or singer entry, a recording. A record the editor has no line for (a new record, a
 * citation, a note, a passage covered) marks the line it hangs from as changed. A new row also
 * shows as a line of its own in its set, at its place. Pure: no database, no React.
 */

/** A row the proposal adds to a stored set, shown in its place among the set's rows. */
export interface ProposedRow {
  key: string;
  setKey: string;
  sortKey: string;
  label: string;
}

export interface ProposalMarks {
  /** The kind of change the proposal makes to each line, by the draft's key of the line. */
  marks: Map<string, ChangeKind>;
  /** The new rows of each stored set, by the set's key, in the order of their sort keys. */
  rows: Map<string, ProposedRow[]>;
}

/** The draft's key prefix of each record type that has its own line in the editor. */
const OWN_LINE: Record<string, string> = {
  Set: "set",
  Segment: "seg",
  BillEntry: "bill",
  LineupEntry: "lu",
  VocalEntry: "vo",
  Recording: "rec",
};

const KIND: Record<ProposedRecord["op"], ChangeKind> = { create: "new", update: "changed", delete: "removed" };

/** The key of every line of the draft that a stored record has, by `Type:id`. */
function linesOf(doc: DraftDoc): Map<string, string> {
  const lines = new Map<string, string>([[`Show:${doc.showId}`, "show"]]);
  const add = (type: string, item: { id: number | null; key: string }) => {
    if (item.id !== null) lines.set(`${type}:${item.id}`, item.key);
  };
  for (const set of doc.sets) {
    add("Set", set);
    for (const segment of set.segments) add("Segment", segment);
  }
  for (const entry of doc.bill) add("BillEntry", entry);
  for (const entry of allLineup(doc)) add("LineupEntry", entry);
  for (const vocal of allVocals(doc)) add("VocalEntry", vocal);
  for (const recording of doc.recordings ?? []) add("Recording", recording);
  return lines;
}

/** The line a record hangs from, by the parent its fields name; null when the editor has none. */
function parentLine(lines: Map<string, string>, record: ProposedRecord): string | null {
  const { showId, setId, segmentId, entityId, fromId } = record.parent;
  if (segmentId !== undefined && lines.has(`Segment:${segmentId}`)) return lines.get(`Segment:${segmentId}`)!;
  if (setId !== undefined && lines.has(`Set:${setId}`)) return lines.get(`Set:${setId}`)!;
  // A citation, a note's attachment or a mention names a record by its shared ID, whatever its type.
  for (const id of [entityId, fromId]) {
    if (id === undefined) continue;
    for (const type of ["Show", ...Object.keys(OWN_LINE)]) if (lines.has(`${type}:${id}`)) return lines.get(`${type}:${id}`)!;
  }
  if (showId !== undefined && lines.has(`Show:${showId}`)) return "show";
  return null;
}

/** The marks of one proposal on a draft of its show. */
export function proposalMarks(doc: DraftDoc, records: ProposedRecord[]): ProposalMarks {
  const lines = linesOf(doc);
  const marks = new Map<string, ChangeKind>();
  const rows = new Map<string, ProposedRow[]>();
  // The record's own line takes its kind; a line it hangs from is only marked changed, never over a stronger mark.
  const hangs: string[] = [];
  for (const record of records) {
    const own = record.op === "create" ? undefined : lines.get(`${record.type}:${record.id}`);
    if (own && (record.type === "Show" || record.type in OWN_LINE)) {
      marks.set(own, KIND[record.op]);
      continue;
    }
    const parent = parentLine(lines, record);
    if (parent) hangs.push(parent);
    const { setId, sortKey } = record.parent;
    if (record.type === "Segment" && record.op === "create" && setId !== undefined && sortKey !== undefined && parent?.startsWith("set-")) {
      rows.set(parent, [...(rows.get(parent) ?? []), { key: `proposed-${record.id}`, setKey: parent, sortKey, label: record.label }]);
    }
  }
  for (const key of hangs) if (!marks.has(key)) marks.set(key, "changed");
  for (const list of rows.values()) list.sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0));
  return { marks, rows };
}
