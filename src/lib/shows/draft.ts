import { draftOfSegment, draftOfShow, type Edit, type SegmentDraft, type ShowDraft } from "./edit-edits";
import type { EditChoice, ShowEditData } from "./edit-types";

/**
 * The draft of the show editor. The page holds one working copy of the show. The editor never
 * saves on its own: `buildChanges` (draft-changes.ts) compares the working copy with the base it
 * started from and returns the changes, each with the edits for the shared admin save
 * (docs/CONVENTIONS.md, section 12). The edits have the shape the MCP server takes, with `ref`
 * for new records that hang from other new records. Pure functions: no database, no React.
 */

export interface DraftShow {
  fields: ShowDraft;
  placeLabel: string | null;
  /** The names of the place now picked. A new place starts with its latest name. */
  placeNames: EditChoice[];
  bandLabel: string | null;
}

export interface DraftBillEntry {
  /** `bill-<id>` for a stored entry, `bill-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  position: number;
  role: string;
  certainty: string;
  /** The act, for a new entry. */
  act: { kind: "band" | "person"; id: number } | null;
  actName: string;
  actHref: string | null;
  removed: boolean;
}

export interface DraftSegment {
  key: string;
  id: number | null;
  rev: number;
  parentKey: string | null;
  sortKey: string;
  values: SegmentDraft;
  workLabel: string | null;
  /** The user moved it. It gives up its sort key before the segments around it do. */
  moved?: boolean;
}

export interface DraftSet {
  key: string;
  id: number | null;
  rev: number;
  position: number;
  setTypeId: number;
  /** In reading order: a container comes before its children. */
  segments: DraftSegment[];
}

export interface DraftNote {
  key: string;
  noteId: number | null;
  noteRev: number;
  attachmentId: number | null;
  body: string;
  isPublic: boolean;
  alsoAttachedTo: number;
  removed: boolean;
}

export interface DraftDoc {
  showId: number;
  showRev: number;
  show: DraftShow;
  bill: DraftBillEntry[];
  sets: DraftSet[];
  notes: DraftNote[];
  /** Counts the new records, so each new key is unique. */
  seq: number;
}

export function draftOfData(data: ShowEditData): DraftDoc {
  return {
    showId: data.id,
    showRev: data.rev,
    show: {
      fields: draftOfShow(data),
      placeLabel: data.place?.label ?? null,
      placeNames: data.place?.names ?? [],
      bandLabel: data.band?.label ?? null,
    },
    bill: data.bill.map((entry) => ({
      key: `bill-${entry.id}`,
      id: entry.id,
      rev: entry.rev,
      position: entry.position,
      role: entry.role,
      certainty: entry.certainty,
      act: null,
      actName: entry.actName,
      actHref: entry.actHref,
      removed: false,
    })),
    sets: data.sets.map((set) => ({
      key: `set-${set.id}`,
      id: set.id,
      rev: set.rev,
      position: set.position,
      setTypeId: set.setTypeId,
      segments: set.segments.map((segment) => ({
        key: `seg-${segment.id}`,
        id: segment.id,
        rev: segment.rev,
        parentKey: segment.parentId === null ? null : `seg-${segment.parentId}`,
        sortKey: segment.sortKey,
        values: draftOfSegment(segment),
        workLabel: segment.workTitle,
      })),
    })),
    notes: data.notes.map((note) => ({
      key: `note-${note.attachmentId}`,
      noteId: note.noteId,
      noteRev: note.noteRev,
      attachmentId: note.attachmentId,
      body: note.body,
      isPublic: note.isPublic,
      alsoAttachedTo: note.alsoAttachedTo,
      removed: false,
    })),
    seq: 0,
  };
}

/** A key for the next new record of a kind ("bill", "set", "seg" or "note"). */
export function newKey(doc: DraftDoc, kind: string): { key: string; seq: number } {
  const seq = doc.seq + 1;
  return { key: `${kind}-new${seq}`, seq };
}

/** The depth and the displayed number ("1", "1.1", "2") of each segment of a set. */
export function numberSegments(segments: DraftSegment[]): Map<string, { depth: number; number: string }> {
  const out = new Map<string, { depth: number; number: string }>();
  const counts = new Map<string | null, number>();
  const byKey = new Map(segments.map((s) => [s.key, s]));
  for (const segment of segments) {
    const parent = segment.parentKey !== null && byKey.has(segment.parentKey) ? segment.parentKey : null;
    const count = (counts.get(parent) ?? 0) + 1;
    counts.set(parent, count);
    const above = parent === null ? null : out.get(parent);
    out.set(segment.key, { depth: above ? above.depth + 1 : 0, number: above ? `${above.number}.${count}` : String(count) });
  }
  return out;
}

// --- Changes ---

export type ChangeKind = "new" | "changed" | "removed";

export interface ChangeLine {
  field: string;
  before: string | null;
  after: string | null;
}

/** One record that the draft adds, changes or removes. The unit of the review. */
export interface Change {
  /** The key of the record: `show`, or the key of the bill entry, set, segment or note. */
  key: string;
  kind: ChangeKind;
  title: string;
  lines: ChangeLine[];
  edits: Edit[];
  /** The keys of the changes that must save first, for example the new set of a new segment. */
  needs: string[];
  /** A problem that stops this change from saving, in words. */
  error?: string;
}

/** The edits of the chosen changes, in order. */
export const editsOf = (changes: Change[], keys: ReadonlySet<string>): Edit[] => changes.filter((c) => keys.has(c.key)).flatMap((c) => c.edits);

/** Tick or untick one change. A change brings what it needs; an untick drops what needs it. */
export function toggleChange(changes: Change[], ticked: ReadonlySet<string>, key: string, on: boolean): Set<string> {
  const next = new Set(ticked);
  const byKey = new Map(changes.map((c) => [c.key, c]));
  const add = (k: string) => {
    if (next.has(k) || !byKey.has(k)) return;
    next.add(k);
    for (const need of byKey.get(k)!.needs) add(need);
  };
  const drop = (k: string) => {
    if (!next.delete(k)) return;
    for (const change of changes) if (change.needs.includes(k)) drop(change.key);
  };
  if (on) add(key);
  else drop(key);
  return next;
}

/** The kind of change of each record, for the marks in the rows. */
export const marksOf = (changes: Change[]): Map<string, ChangeKind> => new Map(changes.map((c) => [c.key, c.kind]));
