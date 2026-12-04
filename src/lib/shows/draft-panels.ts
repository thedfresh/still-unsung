import { publicMarkOf } from "@/lib/data/visibility/filters";
import { panelChanges, type DraftPanel, type OrphanCheck, type PanelMention, type PanelNote } from "@/lib/records/record-panel";
import { newKey, numberSegments, type Change, type DraftDoc } from "./draft";
import type { EditChoice, ShowEditData } from "./edit-types";

/**
 * The record panels of the show draft (HSA-337): one for the show (key `show`), one for each
 * stored set (`set-<id>`) and one for each stored segment (`seg-<id>`). A new set or row has no
 * panel until it is saved. Pure: no database, no React.
 */

/** The panels as the stored show has them. */
export function panelsOfData(data: ShowEditData): Record<string, DraftPanel> {
  return Object.fromEntries(Object.entries(data.panels).map(([key, panel]) => [key, { entityId: panel.entityId, notes: panel.notes, mentions: panel.mentions }]));
}

/** Change the panel of one record. `newKey` gives each new note or mention a key unique in the draft. */
export function withPanel(doc: DraftDoc, recordKey: string, change: (panel: DraftPanel, newKey: (kind: "note" | "ref") => string) => DraftPanel): DraftDoc {
  const panel = doc.panels[recordKey];
  if (!panel) return doc;
  let seq = doc.seq;
  const next = change(panel, (kind) => {
    const made = newKey({ ...doc, seq }, kind);
    seq = made.seq;
    return made.key;
  });
  return { ...doc, seq, panels: { ...doc.panels, [recordKey]: next } };
}

/** Every note of every panel, in the order of the panels. */
export const allPanelNotes = (doc: DraftDoc): PanelNote[] => Object.values(doc.panels).flatMap((p) => p.notes);
export const allPanelMentions = (doc: DraftDoc): PanelMention[] => Object.values(doc.panels).flatMap((p) => p.mentions);

/**
 * The records whose panel saves, with the words that name each: the show, each set that stays
 * and each row that stays. A deleted set or row takes its notes and mentions with it.
 */
function livePanels(work: DraftDoc): Map<string, string> {
  const out = new Map<string, string>([["show", "the show"]]);
  work.sets
    .filter((set) => !set.removed)
    .forEach((set, index) => {
      out.set(set.key, `set ${index + 1}`);
      const numbers = numberSegments(set.segments);
      for (const segment of set.segments) {
        if (segment.removed) continue;
        out.set(segment.key, segment.workLabel ? `"${segment.workLabel}" (set ${index + 1})` : `row ${numbers.get(segment.key)?.number ?? ""} of set ${index + 1}`);
      }
    });
  return out;
}

/**
 * Whether removing a note's attachment leaves its Note with none, decided over the whole draft.
 * A note shared by two records of the show goes only when every attachment is removed, and the
 * last removed one carries the delete, so the Note is deleted once and never left behind.
 */
function orphanCheck(work: DraftDoc, live: Map<string, string>): OrphanCheck {
  const removed = new Map<number, string[]>();
  for (const key of live.keys()) {
    for (const note of work.panels[key]?.notes ?? []) {
      if (note.removed && note.noteId !== null) removed.set(note.noteId, [...(removed.get(note.noteId) ?? []), note.key]);
    }
  }
  return (note, stored) => {
    const gone = removed.get(stored.noteId as number) ?? [];
    return gone.length === stored.elsewhere.length + 1 && gone[gone.length - 1] === note.key;
  };
}

/** The changes of every panel, in the order of the panels. */
export function panelsChanges(base: DraftDoc, work: DraftDoc, kinds: EditChoice[]): Change[] {
  const live = livePanels(work);
  const orphan = orphanCheck(work, live);
  return Object.entries(work.panels).flatMap(([key, panel]) => {
    const where = live.get(key);
    return where === undefined ? [] : panelChanges(base.panels[key], panel, where, kinds, orphan);
  });
}

/**
 * A draft kept before the panels existed opens with the stored panels. Its show notes, kept as
 * `notes`, become the notes of the show's panel.
 */
export function fillPanels(doc: DraftDoc, stored: DraftDoc): DraftDoc {
  if (doc.panels) return doc;
  type OldNote = Parameters<typeof publicMarkOf>[0] & { key: string; noteId: number | null; noteRev: number; attachmentId: number | null; body: string; removed: boolean };
  const old = (doc as { notes?: OldNote[] }).notes;
  const show = stored.panels.show;
  if (!old || !show) return { ...doc, panels: stored.panels };
  const notes: PanelNote[] = old.map((n) => ({
    key: n.key,
    noteId: n.noteId,
    noteRev: n.noteRev,
    attachmentId: n.attachmentId,
    body: n.body,
    publicMark: publicMarkOf(n),
    elsewhere: show.notes.find((s) => s.key === n.key)?.elsewhere ?? [],
    removed: n.removed,
  }));
  return { ...doc, panels: { ...stored.panels, show: { ...show, notes } } };
}

/** The notes and mentions the stored show has and the old base had not, oldest first: what a save created. */
export function createdInPanels(stored: DraftDoc, oldBase: DraftDoc): { notes: PanelNote[]; mentions: PanelMention[] } {
  const oldNotes = new Set(allPanelNotes(oldBase).map((n) => n.attachmentId));
  const oldMentions = new Set(allPanelMentions(oldBase).map((m) => m.id));
  return {
    notes: allPanelNotes(stored).filter((n) => !oldNotes.has(n.attachmentId)).sort((a, b) => a.attachmentId! - b.attachmentId!),
    mentions: allPanelMentions(stored).filter((m) => !oldMentions.has(m.id)).sort((a, b) => a.id! - b.id!),
  };
}

/** How `rebasePanels` reads the save: which keys saved, which were deleted, and the stored key of a new one. */
export interface PanelRebase {
  saved: (key: string) => boolean;
  gone: (key: string) => boolean;
  unsaved: (key: string) => boolean;
  remap: (key: string) => string;
}

/**
 * The panels after a save of some changes (draft-rebase.ts). The working copy: a note or mention
 * that saved takes the stored key, IDs and version; a deleted one goes; the rest stays as typed.
 * The base: the stored panels, with the old base for what did not save. A record that is gone
 * loses its panel, and a record the save made gets its stored panel.
 */
export function rebasePanels(oldBase: DraftDoc, work: DraftDoc, stored: DraftDoc, r: PanelRebase): { work: Record<string, DraftPanel>; base: Record<string, DraftPanel> } {
  const storedNotes = new Map(allPanelNotes(stored).map((n) => [n.key, n]));
  const storedMentions = new Map(allPanelMentions(stored).map((m) => [m.key, m]));
  const oldNotes = new Map(allPanelNotes(oldBase).map((n) => [n.key, n]));
  const oldMentions = new Map(allPanelMentions(oldBase).map((m) => [m.key, m]));
  const nextWork: Record<string, DraftPanel> = { ...stored.panels };
  for (const [key, panel] of Object.entries(work.panels)) {
    if (!stored.panels[key]) continue;
    const notes = panel.notes
      .filter((n) => !r.gone(n.key))
      .map((n) => {
        const s = r.saved(n.key) ? storedNotes.get(r.remap(n.key)) : undefined;
        return s ? { ...n, key: s.key, noteId: s.noteId, noteRev: s.noteRev, attachmentId: s.attachmentId } : n;
      });
    const mentions = panel.mentions
      .filter((m) => !r.gone(m.key))
      .map((m) => {
        const s = r.saved(m.key) ? storedMentions.get(r.remap(m.key)) : undefined;
        return s ? { ...m, key: s.key, id: s.id, rev: s.rev } : m;
      });
    nextWork[key] = { ...panel, notes, mentions };
  }
  const nextBase = Object.fromEntries(
    Object.entries(stored.panels).map(([key, panel]) => [
      key,
      {
        ...panel,
        notes: panel.notes.map((n) => (r.unsaved(n.key) ? (oldNotes.get(n.key) ?? n) : n)),
        mentions: panel.mentions.map((m) => (r.unsaved(m.key) ? (oldMentions.get(m.key) ?? m) : m)),
      },
    ]),
  );
  return { work: nextWork, base: nextBase };
}
