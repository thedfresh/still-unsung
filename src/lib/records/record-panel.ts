import { publicMarkField } from "@/lib/data/visibility/filters";
import type { PickerKind } from "@/lib/data/picker";
import type { Change } from "@/lib/shows/draft";
import { diffLines, word } from "@/lib/shows/draft-words";
import type { Edit } from "@/lib/shows/edit-edits";
import type { Choice } from "./edit-types";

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
}

/** One past change of the record, for the panel's list. */
export interface PanelChangeLine {
  changesetId: number;
  /** The date it was applied, `1978-05-23`. */
  when: string;
  summary: string;
  /** "created", "changed" or "deleted". */
  action: string;
}

/** What the panel shows and does not edit: the outside links and the recent changes. */
export interface PanelFacts {
  links: Array<{ system: string; value: string }>;
  changes: PanelChangeLine[];
}

/** A change to one panel: the next keys come from `newKey` ("note" or "ref"). */
export type PanelUpdate = (change: (panel: DraftPanel, newKey: (kind: "note" | "ref") => string) => DraftPanel) => void;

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

export const removeMention = (panel: DraftPanel, key: string, removed = true): DraftPanel => ({ ...panel, mentions: dropRow(panel.mentions, key, (m) => m.id === null, removed) });

const who = (publicMark: boolean) => (publicMark ? "Public" : "Private");

function noteChanges(entityId: number, base: DraftPanel | undefined, work: DraftPanel, where: string): Change[] {
  const baseOf = new Map((base?.notes ?? []).map((n) => [n.key, n]));
  const out: Change[] = [];
  work.notes.forEach((note, at) => {
    const title = `Note ${at + 1} on ${where}`;
    const body = note.body.trim();
    const problem = body === "" ? { error: "Write the note text." } : {};
    const old = baseOf.get(note.key);
    if (note.noteId === null) {
      const lines = [
        { field: "Text", before: null, after: body },
        { field: "Who sees it", before: null, after: who(note.publicMark) },
      ];
      const edits: Edit[] = [
        { op: "create", type: "Note", ref: note.key, fields: { body, ...publicMarkField(note.publicMark) } },
        { op: "create", type: "NoteAttachment", fields: { noteId: { ref: note.key }, entityId } },
      ];
      out.push({ key: note.key, kind: "new", title, lines, edits, needs: [], ...problem });
      return;
    }
    if (!old) return;
    if (note.removed) {
      // A note that no other record uses goes too, so no orphan note stays.
      const edits: Edit[] = [{ op: "delete", type: "NoteAttachment", id: old.attachmentId! }];
      if (old.elsewhere.length === 0) edits.push({ op: "delete", type: "Note", id: old.noteId!, rev: old.noteRev });
      out.push({ key: note.key, kind: "removed", title, lines: [{ field: "Text", before: old.body, after: null }], edits, needs: [] });
      return;
    }
    const fields: Record<string, unknown> = {};
    if (body !== old.body) fields.body = body;
    if (note.publicMark !== old.publicMark) Object.assign(fields, publicMarkField(note.publicMark));
    if (Object.keys(fields).length === 0) return;
    const lines = diffLines([
      ["Text", old.body, body],
      ["Who sees it", who(old.publicMark), who(note.publicMark)],
    ]);
    out.push({ key: note.key, kind: "changed", title, lines, edits: [{ op: "update", type: "Note", id: note.noteId, rev: old.noteRev, fields }], needs: [], ...problem });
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
  const out: Change[] = [];
  work.mentions.forEach((mention, at) => {
    const title = `Mention ${at + 1} on ${where}`;
    const problem = mention.target === null ? { error: "Pick the record it mentions." } : {};
    const old = baseOf.get(mention.key);
    if (mention.id === null) {
      const edits: Edit[] = [{ op: "create", type: "Reference", fields: mentionFields(entityId, mention) }];
      out.push({ key: mention.key, kind: "new", title, lines: mentionLines(null, mention, kinds), edits, needs: [], ...problem });
      return;
    }
    if (!old) return;
    if (mention.removed) {
      out.push({ key: mention.key, kind: "removed", title, lines: mentionLines(old, null, kinds), edits: [{ op: "delete", type: "Reference", id: mention.id, rev: old.rev }], needs: [] });
      return;
    }
    const before = mentionFields(entityId, old);
    const after = mentionFields(entityId, mention);
    const fields = Object.fromEntries(Object.entries(after).filter(([field, value]) => before[field as keyof typeof before] !== value));
    if (Object.keys(fields).length === 0) return;
    out.push({ key: mention.key, kind: "changed", title, lines: mentionLines(old, mention, kinds), edits: [{ op: "update", type: "Reference", id: mention.id, rev: old.rev, fields }], needs: [], ...problem });
  });
  return out;
}

/**
 * The changes one panel makes: its notes, then its mentions. `where` names the record in the
 * titles ("the show", "set 2"); `kinds` gives the words of a mention's kind.
 */
export function panelChanges(base: DraftPanel | undefined, work: DraftPanel, where: string, kinds: Choice[]): Change[] {
  return [...noteChanges(work.entityId, base, work, where), ...mentionChanges(work.entityId, base, work, where, kinds)];
}
