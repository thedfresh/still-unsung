import { citationChanges, type PanelCitation } from "@/lib/citations/cite";
import type { PickerKind } from "@/lib/data/picker";
import type { Change } from "@/lib/shows/draft";
import { diffLines, word } from "@/lib/shows/draft-words";
import type { ChangeLine, Choice } from "./edit-types";
import { rowEdits } from "./edit-values";
import { noteStepEdits, noteText, type NoteStep } from "./note-edits";

/**
 * The record panel (HSA-337): the notes and mentions of one record, as a draft, and the changes
 * they make for the shared save. The show editor uses it on the show, on each set and on the
 * opened row. Pure: no database, no React.
 */

/** A note attached to the record. A new note has no IDs yet. */
export interface PanelNote {
  /** `note-<attachmentId>` for a stored note, `note-new<n>` for a new one. */
  key: string;
  noteId: number | null;
  noteRev: number;
  attachmentId: number | null;
  /** Markdown with wikilinks. */
  body: string;
  /** Whether readers see the note. */
  publicMark: boolean;
  /** The other records the same note is attached to, by name. An edit changes it there too. */
  elsewhere: string[];
  removed: boolean;
}

/** A mention (a `Reference` from the record): a kind, the record it names, who said it, how sure. */
export interface PanelMention {
  /** `ref-<id>` for a stored mention, `ref-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  referenceKindId: number;
  /** The kind of record the picker searches. Null for a stored target of another kind. */
  targetKind: PickerKind | null;
  target: Choice | null;
  /** The stored target of another kind, kept while the kind is changed, so the change can be undone. */
  otherTarget?: Choice | null;
  saidBy: Choice | null;
  certainty: string;
  removed: boolean;
}

/** The part of a record that the panel edits. Only a stored record has one. */
export interface DraftPanel {
  /** The record's `entities` ID. */
  entityId: number;
  notes: PanelNote[];
  mentions: PanelMention[];
  /** The citations of the record's facts (HSA-230). */
  citations: PanelCitation[];
}

/** One past change of the record, for the panel's list. */
export type PanelChangeLine = ChangeLine;

/** What the panel shows and does not edit: the outside links and the recent changes. */
export interface PanelFacts {
  links: Array<{ system: string; value: string }>;
  changes: PanelChangeLine[];
}

/** The kinds of new row a panel makes, each with its own keys. */
export type PanelKeyKind = "note" | "ref" | "cite";

/** A change to one panel: the next keys come from `newKey` ("note", "ref" or "cite"). */
export type PanelUpdate = (change: (panel: DraftPanel, newKey: (kind: PanelKeyKind) => string) => DraftPanel) => void;

const replace = <T extends { key: string }>(list: T[], key: string, patch: Partial<T>): T[] => list.map((item) => (item.key === key ? { ...item, ...patch } : item));

/** A new row leaves the list; a stored row stays, marked removed, until the draft saves. */
const dropRow = <T extends { key: string; removed: boolean }>(list: T[], key: string, isNew: (row: T) => boolean, removed: boolean): T[] =>
  list.flatMap((row) => (row.key !== key ? [row] : isNew(row) ? [] : [{ ...row, removed }]));

export const addNote = (panel: DraftPanel, key: string, body: string, publicMark: boolean): DraftPanel => ({
  ...panel,
  notes: [...panel.notes, { key, noteId: null, noteRev: 0, attachmentId: null, body, publicMark, elsewhere: [], removed: false }],
});

export const patchNote = (panel: DraftPanel, key: string, patch: Partial<Pick<PanelNote, "body" | "publicMark">>): DraftPanel => ({ ...panel, notes: replace<PanelNote>(panel.notes, key, patch) });

export const removeNote = (panel: DraftPanel, key: string, removed = true): DraftPanel => ({ ...panel, notes: dropRow(panel.notes, key, (n) => n.noteId === null, removed) });

export const addMention = (panel: DraftPanel, key: string, referenceKindId: number): DraftPanel => ({
  ...panel,
  mentions: [...panel.mentions, { key, id: null, rev: 0, referenceKindId, targetKind: "person", target: null, saidBy: null, certainty: "CONFIRMED", removed: false }],
});

export const patchMention = (panel: DraftPanel, key: string, patch: Partial<Omit<PanelMention, "key" | "id" | "rev">>): DraftPanel => ({ ...panel, mentions: replace<PanelMention>(panel.mentions, key, patch) });

/**
 * Change the kind of record a mention names. A stored target of another kind (`targetKind` null)
 * is kept in `otherTarget`, so choosing "another kind" again brings it back.
 */
export function setTargetKind(panel: DraftPanel, key: string, kind: PickerKind | null): DraftPanel {
  const mention = panel.mentions.find((m) => m.key === key);
  if (!mention) return panel;
  if (kind === null) return patchMention(panel, key, { targetKind: null, target: mention.otherTarget ?? mention.target, otherTarget: null });
  return patchMention(panel, key, { targetKind: kind, target: null, otherTarget: mention.otherTarget ?? (mention.targetKind === null ? mention.target : null) });
}

export const removeMention = (panel: DraftPanel, key: string, removed = true): DraftPanel => ({ ...panel, mentions: dropRow(panel.mentions, key, (m) => m.id === null, removed) });

const who = (publicMark: boolean) => (publicMark ? "Public" : "Private");

/**
 * What the whole draft decides about a note that other records share. A shared note is one Note:
 * its text and who sees it are one value, so one copy makes the update; a removal that leaves the
 * Note with no attachment is carried by one removed copy, and the removals save together.
 */
export interface NoteRules {
  /** True when removing this copy's attachment also deletes the Note (it is the last attachment to go). */
  orphan: (note: PanelNote, stored: PanelNote) => boolean;
  /** The keys of the changes this removal needs: the other removals of the same Note. */
  needs: (note: PanelNote) => string[];
  /** True when this copy makes the one update of the Note's text and public mark. */
  speaks: (note: PanelNote) => boolean;
}
/** The rules when a panel stands alone: the Note goes when no other record has it. */
const ALONE: NoteRules = { orphan: (_note, stored) => stored.elsewhere.length === 0, needs: () => [], speaks: () => true };

const noteStep = (n: PanelNote): NoteStep => ({ key: n.key, noteId: n.noteId, noteRev: n.noteRev, attachmentId: n.attachmentId, body: n.body, publicMark: n.publicMark, removed: n.removed });

function noteChanges(entityId: number, base: DraftPanel | undefined, work: DraftPanel, where: string, rules: NoteRules): Change[] {
  const baseOf = new Map((base?.notes ?? []).map((n) => [n.key, n]));
  const out: Change[] = [];
  work.notes.forEach((note, at) => {
    const title = `Note ${at + 1} on ${where}`;
    const body = noteText(note);
    const problem = body === "" ? { error: "Write the note text." } : {};
    const old = baseOf.get(note.key);
    if (note.noteId !== null && !old) return;
    // The text of a shared note is one value: one copy makes its update, the other copies make none.
    if (note.noteId !== null && !note.removed && !rules.speaks(note)) return;
    const edits = noteStepEdits(entityId, old && noteStep(old), noteStep(note), old !== undefined && rules.orphan(note, old));
    if (note.noteId === null) {
      if (note.removed) return;
      const lines = [
        { field: "Text", before: null, after: body },
        { field: "Who sees it", before: null, after: who(note.publicMark) },
      ];
      out.push({ key: note.key, kind: "new", title, lines, edits, needs: [], ...problem });
    } else if (note.removed) {
      out.push({ key: note.key, kind: "removed", title, lines: [{ field: "Text", before: old!.body, after: null }], edits, needs: rules.needs(note) });
    } else if (edits.length > 0) {
      const lines = diffLines([
        ["Text", noteText(old!), body],
        ["Who sees it", who(old!.publicMark), who(note.publicMark)],
      ]);
      out.push({ key: note.key, kind: "changed", title, lines, edits, needs: [], ...problem });
    }
  });
  return out;
}

/** The stored fields of a mention, as the shared save names them. */
const mentionFields = (entityId: number, m: PanelMention) => ({ fromId: entityId, toId: m.target?.id ?? null, referenceKindId: m.referenceKindId, saidById: m.saidBy?.id ?? null, certainty: m.certainty });

function mentionLines(old: PanelMention | null, m: PanelMention | null, kinds: Choice[]) {
  const kind = (x: PanelMention | null) => (x ? (kinds.find((k) => k.id === x.referenceKindId)?.label ?? `Kind ${x.referenceKindId}`) : null);
  return diffLines([
    ["Kind", kind(old), kind(m)],
    ["Record", old?.target?.label ?? null, m?.target?.label ?? null],
    ["Said by", old?.saidBy?.label ?? null, m?.saidBy?.label ?? null],
    ["How sure", word(old?.certainty), word(m?.certainty)],
  ]);
}

function mentionChanges(entityId: number, base: DraftPanel | undefined, work: DraftPanel, where: string, kinds: Choice[]): Change[] {
  const baseOf = new Map((base?.mentions ?? []).map((m) => [m.key, m]));
  const values = (m: PanelMention) => (m.target === null ? null : mentionFields(entityId, m));
  const out: Change[] = [];
  work.mentions.forEach((mention, at) => {
    const title = `Mention ${at + 1} on ${where}`;
    const problem = mention.target === null && !mention.removed ? { error: "Pick the record it mentions." } : {};
    const old = baseOf.get(mention.key);
    if (mention.id !== null && !old) return;
    if (mention.id === null && mention.removed) return;
    const edits = rowEdits("Reference", [mention], old ? [old] : [], values, true);
    const kind = mention.id === null ? "new" : mention.removed ? "removed" : "changed";
    if (kind === "changed" && edits.length === 0 && !problem.error) return;
    out.push({ key: mention.key, kind, title, lines: mentionLines(old ?? null, kind === "removed" ? null : mention, kinds), edits, needs: [], ...problem });
  });
  return out;
}

/**
 * The changes one panel makes: its notes, its mentions, then its citations. `where` names the record in the
 * titles ("the show", "set 2"); `kinds` gives the words of a mention's kind; `rules` decides, over the
 * whole draft, what a shared note does.
 */
export function panelChanges(base: DraftPanel | undefined, work: DraftPanel, where: string, kinds: Choice[], rules: NoteRules = ALONE): Change[] {
  return [
    ...noteChanges(work.entityId, base, work, where, rules),
    ...mentionChanges(work.entityId, base, work, where, kinds),
    ...citationChanges(work.entityId, base?.citations ?? [], work.citations, where),
  ];
}
