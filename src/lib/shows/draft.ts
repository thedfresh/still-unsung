import type { Change, ChangeKind } from "@/lib/changes/draft-change";
import { draftOfSegment, draftOfShow, type Edit, type SegmentDraft, type ShowDraft } from "./edit-edits";
import { allLineup, draftOfLineup, type DraftLineupEntry } from "./draft-lineup";
import { allVocals, draftOfVocals, type DraftVocal } from "./draft-vocals";
import { allPanelCitations, allPanelExternalIds, allPanelMentions, allPanelNotes, panelsOfData } from "./draft-panels";
import { draftOfRecordings, type DraftRecording } from "./draft-recordings";
import { draftOfTapeWant, type DraftTapeWant } from "./draft-tape-want";
import type { DraftPanel } from "@/lib/records/record-panel";
import type { PanelFields } from "@/lib/records/edit-types";
import { allLyricRecords, lyricsOfSegment, type SegmentLyricsDraft } from "./draft-lyrics";
import type { EditAttached, EditChoice, ShowEditData } from "./edit-types";
import { evidenceOf, type EvidenceChoice } from "@/lib/evidence-choice";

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
  /** The name of the show type now picked. */
  showTypeLabel: string | null;
  /** The name of the event kind now picked; null for none. */
  eventKindLabel: string | null;
}

/** A bill row of the draft. Its page text and public mark (HSA-358) are in the record footer of its ⋯ panel. */
export interface DraftBillEntry extends Partial<PanelFields> {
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
  sortKey: string;
  values: SegmentDraft;
  workLabel: string | null;
  /** The user moved it. It gives up its sort key before the segments around it do. */
  moved?: boolean;
  /**
   * The text in the title field while no work, talk or unknown song is chosen (setlist-row.ts).
   * Absent once one is chosen.
   */
  typed?: string;
  /** True when the save makes a work named by `workLabel`, in the same changeset. */
  newWork?: boolean;
  /** The picked work's default delivery, for the row's chips. */
  workDefaultDelivery?: string | null;
  /** HSA-372: the passages covered, the variants ticked and the renditions. A draft kept before this existed has none (`fillLyrics`). */
  lyrics?: SegmentLyricsDraft;
  /** Who is not on this song, and the song's guests. A draft kept before this existed has none. */
  lineup?: DraftLineupEntry[];
  /** The vocal entries of the whole song. */
  vocals?: DraftVocal[];
  /** What hangs from a stored segment: a delete of the row deletes these too. */
  attached?: EditAttached[];
  /** The number the saved show gives a stored row. A strip names a deleted row by it. A new row has none. */
  savedNumber?: string;
  /** A stored row the user deleted. It stays in the list until the draft saves, and can be restored. */
  removed?: boolean;
}

/** A set of the draft. Its page text and public mark (`PanelFields`) are in the set's record footer. */
export interface DraftSet extends PanelFields {
  key: string;
  id: number | null;
  rev: number;
  position: number;
  setTypeId: number;
  /** The set's own band, when it differs from the show's. */
  band: EditChoice | null;
  incompleteReasonId: number | null;
  /** A stored set the user deleted, with its rows. It stays in the list until the draft saves. */
  removed?: boolean;
  /** In order: a set is a flat list (item 148). */
  segments: DraftSegment[];
  /** The people absent from the whole set, and its guests. */
  lineup: DraftLineupEntry[];
}

export interface DraftDoc {
  showId: number;
  showRev: number;
  show: DraftShow;
  bill: DraftBillEntry[];
  /** The show-level lineup: who is absent from the show, and its guests. */
  lineup: DraftLineupEntry[];
  sets: DraftSet[];
  /** The show's recordings (HSA-360). Absent in a draft kept before they were edited here (`fillRecordings`). */
  recordings?: DraftRecording[];
  /** HSA-628: the show's entry for "Tapes we're looking for", at most one. Absent in a draft kept before it was edited here (`fillTapeWants`). */
  tapeWants?: DraftTapeWant[];
  /** The record panel of the show and of each stored set and segment, by the record's key (draft-panels.ts). */
  panels: Record<string, DraftPanel>;
  /**
   * HSA-373: the lyric page drafts opened from this show's rows, by work ID. Only the working copy
   * holds them; each part carries its own base. The type is opaque here: `src/lib/drafts/joined.ts` owns the shape and narrows it.
   */
  lyrics?: Record<string, unknown>;
  /**
   * HSA-395: the records where an agent's proposal, copied into this draft, and the draft's own
   * changes give different values (`draft-proposal.ts`). The draft keeps its own until each is settled.
   */
  conflicts?: ProposalConflict[];
  /** Counts the new records, so each new key is unique. */
  seq: number;
}

/** One record of the draft that an agent's proposal changes another way than the draft does (HSA-395). */
export interface ProposalConflict {
  /** The record's key in the draft: `show`, or the key of a bill entry, set, row, entry, note … */
  key: string;
  /** The proposal's value at each place inside the record where the two differ, by its path. */
  theirs: Array<{ path: string[]; value: unknown }>;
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
      showTypeLabel: data.showTypes.find((type) => type.id === data.facts.showTypeId)?.label ?? null,
      eventKindLabel: data.eventKinds.find((kind) => kind.id === data.facts.eventKindId)?.label ?? null,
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
      pageText: entry.pageText,
      publicMark: entry.publicMark,
      removed: false,
    })),
    lineup: draftOfLineup(data.lineup),
    sets: data.sets.map((set) => ({
      key: `set-${set.id}`,
      lineup: draftOfLineup(set.lineup),
      id: set.id,
      rev: set.rev,
      position: set.position,
      setTypeId: set.setTypeId,
      band: set.band,
      incompleteReasonId: set.incompleteReasonId,
      pageText: set.pageText,
      publicMark: set.publicMark,
      segments: set.segments.map((segment) => ({
        key: `seg-${segment.id}`,
        id: segment.id,
        rev: segment.rev,
        sortKey: segment.sortKey,
        values: draftOfSegment(segment),
        workLabel: segment.workTitle,
        workDefaultDelivery: segment.workDefaultDelivery,
        lyrics: lyricsOfSegment(segment),
        lineup: draftOfLineup(segment.lineup),
        vocals: draftOfVocals(segment.vocals),
        attached: segment.attached,
        savedNumber: segment.number,
      })),
    })),
    recordings: draftOfRecordings(data.recordingRows ?? [], data.recordingTypes ?? []),
    tapeWants: draftOfTapeWant(data.tapeWant),
    panels: panelsOfData(data),
    seq: 0,
  };
}

/** What changed in the stored show since a draft began. */
export interface Staleness {
  show: boolean;
  bill: number;
  sets: number;
  segments: number;
  lineup: number;
  vocals: number;
  /** HSA-372: passages covered, variants ticked and renditions. */
  lyrics: number;
  notes: number;
  mentions: number;
  citations: number;
  recordings: number;
  externalIds: number;
  /** HSA-628: the tapes page entry. */
  tapeWants: number;
}

function differing<T>(was: T[], now: T[], keyOf: (x: T) => string, revOf: (x: T) => number): number {
  const before = new Map(was.map((x) => [keyOf(x), revOf(x)]));
  const after = new Map(now.map((x) => [keyOf(x), revOf(x)]));
  let n = 0;
  for (const [key, rev] of before) if (after.get(key) !== rev) n++;
  for (const key of after.keys()) if (!before.has(key)) n++;
  return n;
}

/** Compare the base a kept draft began from with the show as stored now. Null when they match. */
export function staleSince(base: DraftDoc, current: DraftDoc): Staleness | null {
  const segments = (doc: DraftDoc) => doc.sets.flatMap((s) => s.segments);
  const found: Staleness = {
    show: base.showRev !== current.showRev,
    bill: differing(base.bill, current.bill, (e) => e.key, (e) => e.rev),
    sets: differing(base.sets, current.sets, (s) => s.key, (s) => s.rev),
    segments: differing(segments(base), segments(current), (s) => s.key, (s) => s.rev),
    lineup: differing(allLineup(base), allLineup(current), (e) => e.key, (e) => e.rev),
    vocals: differing(allVocals(base), allVocals(current), (v) => v.key, (v) => v.rev),
    lyrics: differing(allLyricRecords(base), allLyricRecords(current), (r) => r.key, (r) => r.rev),
    notes: differing(allPanelNotes(base), allPanelNotes(current), (n) => n.key, (n) => n.noteRev),
    mentions: differing(allPanelMentions(base), allPanelMentions(current), (m) => m.key, (m) => m.rev),
    citations: differing(allPanelCitations(base), allPanelCitations(current), (c) => c.key, (c) => c.rev),
    recordings: differing(base.recordings ?? [], current.recordings ?? [], (r) => r.key, (r) => r.rev),
    externalIds: differing(allPanelExternalIds(base), allPanelExternalIds(current), (e) => e.key, (e) => e.rev),
    tapeWants: differing(base.tapeWants ?? [], current.tapeWants ?? [], (t) => t.key, (t) => t.rev),
  };
  return found.show || found.bill || found.sets || found.segments || found.lineup || found.vocals || found.lyrics || found.notes || found.mentions || found.citations || found.recordings || found.externalIds || found.tapeWants ? found : null;
}

/** The words for a staleness: "2 segments and the show changed since this draft began". */
export function describeStaleness(s: Staleness): string {
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    ...(s.segments ? [count(s.segments, "segment", "segments")] : []),
    ...(s.sets ? [count(s.sets, "set", "sets")] : []),
    ...(s.bill ? [count(s.bill, "bill entry", "bill entries")] : []),
    ...(s.lineup ? [count(s.lineup, "lineup entry", "lineup entries")] : []),
    ...(s.vocals ? [count(s.vocals, "vocal entry", "vocal entries")] : []),
    ...(s.lyrics ? [count(s.lyrics, "lyric record", "lyric records")] : []),
    ...(s.notes ? [count(s.notes, "note", "notes")] : []),
    ...(s.mentions ? [count(s.mentions, "mention", "mentions")] : []),
    ...(s.citations ? [count(s.citations, "citation", "citations")] : []),
    ...(s.recordings ? [count(s.recordings, "recording", "recordings")] : []),
    ...(s.externalIds ? [count(s.externalIds, "outside ID", "outside IDs")] : []),
    ...(s.tapeWants ? ["the tapes page entry"] : []),
    ...(s.show ? ["the show"] : []),
  ];
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `${text} changed since this draft began`;
}

/** A key for the next new record of a kind ("bill", "set", "seg", "rec", "tape", "note", "ref", "cite" or "external"). */
export function newKey(doc: DraftDoc, kind: string): { key: string; seq: number } {
  const seq = doc.seq + 1;
  return { key: `${kind}-new${seq}`, seq };
}

/** The displayed number ("1", "2") of each segment of a set. A set is a flat list (item 148). */
export function numberSegments(segments: DraftSegment[]): Map<string, { number: string }> {
  // A deleted row has no number, and the rows after it close the gap.
  return new Map(segments.filter((s) => !s.removed).map((segment, index) => [segment.key, { number: String(index + 1) }]));
}

// --- Changes ---

// The change shapes are neutral (`src/lib/changes/draft-change.ts`): the lyrics draft builds them too.
export type { Change, ChangeKind, ChangeLine } from "@/lib/changes/draft-change";

/** The edits of the chosen changes, in order. */
export function editsOf(changes: Change[], keys: ReadonlySet<string>): Edit[] {
  // A reference between two deleted rows hangs from both, so it comes twice. It goes once.
  const deleted = new Set<string>();
  return changes
    .filter((c) => keys.has(c.key))
    .flatMap((c) => c.edits)
    .filter((e) => {
      if (e.op !== "delete") return true;
      const key = `${e.type}:${e.id}`;
      return !deleted.has(key) && !!deleted.add(key);
    });
}

/** The edits and evidence of the ticked changes, or the reason they cannot be sent. */
export function chosenEdits(changes: Change[], keys: ReadonlySet<string>, choice: EvidenceChoice) {
  const chosen = changes.filter((c) => keys.has(c.key));
  if (chosen.length === 0) return { error: "Tick at least one change." };
  const bad = chosen.find((c) => c.error);
  if (bad) return { error: `${bad.title}: ${bad.error}` };
  const picked = evidenceOf(choice);
  if ("error" in picked) return { error: picked.error };
  return { edits: editsOf(changes, keys), evidence: picked.evidence };
}

/** The keys of the changes that make a new person (`np-1`), band (`new-band`, `new-band-2`) or place. */
const NEW_RECORD_KEY = /^(np-\d+|ns-\d+|new-(place|band)(-\d+)?)$/;

/** Tick or untick one change. A change brings what it needs; an untick drops what needs it. */
export function toggleChange(changes: Change[], ticked: ReadonlySet<string>, key: string, on: boolean): Set<string> {
  const next = new Set(ticked);
  const byKey = new Map(changes.map((c) => [c.key, c]));
  const add = (k: string) => {
    if (next.has(k) || !byKey.has(k)) return;
    next.add(k);
    for (const need of byKey.get(k)!.needs) add(need);
  };
  const freed = new Set<string>();
  const drop = (k: string) => {
    if (!next.delete(k)) return;
    for (const need of byKey.get(k)?.needs ?? []) freed.add(need);
    for (const change of changes) if (change.needs.includes(k)) drop(change.key);
  };
  if (on) add(key);
  else {
    drop(key);
    // A new person, band or place that no ticked change needs any more would save on its own, and a later save would make it twice.
    for (const k of freed) if (NEW_RECORD_KEY.test(k) && !changes.some((c) => next.has(c.key) && c.needs.includes(k))) next.delete(k);
  }
  return next;
}

/** The kind of change of each record, for the marks in the rows. */
export const marksOf = (changes: Change[]): Map<string, ChangeKind> => new Map(changes.map((c) => [c.key, c.kind]));
