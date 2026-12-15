import { citationChanges, type PanelCitation } from "@/lib/citations/cite";
import type { PickerKind } from "@/lib/data/picker";
import { capitalFirst, externalIdNames, mentionNames, noteNames } from "@/lib/data/labels/item-label";
import { NEW_RECORD_PANEL_FIELDS } from "@/lib/data/visibility/filters";
import { dateTextOf, parseDateText, spanColumns, type DateBox, type DateSpan } from "@/lib/partial-date";
import { diffLines, pageRows, whoSees, word, type Change } from "@/lib/changes/draft-change";
import type { ChangeLine, Choice, ExternalIdRow, PanelFields } from "./edit-types";
import { changedFields, orNull, rowEdits } from "./edit-values";
import { noteStepEdits, noteText, type NoteStep } from "./note-edits";
import { externalIdEdits, panelValues } from "./panel-edits";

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

/**
 * A mention (a `Reference` from the record): a kind, the record it names, who said it, how sure;
 * its date (one date box, as the show's), a note, and its own page text and public mark (HSA-358).
 * A stored mention cites its own record: its citations are in the panel `ref-<id>`.
 */
export interface PanelMention extends DateBox, PanelFields {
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
  /** Which line, why: the mention's own short note, not an attached note. */
  note: string;
  removed: boolean;
}

/** The fields of a new mention beside its kind and record: no date, no note, a new record's page text and public mark. */
export const NEW_MENTION_FIELDS: DateBox & PanelFields & { note: string } = { date: "", dateAsWritten: "", dateCertainty: "CONFIRMED", note: "", ...NEW_RECORD_PANEL_FIELDS };

/** The part of a record that the panel edits. Only a stored record has one. */
export interface DraftPanel {
  /** The record's `entities` ID. */
  entityId: number;
  notes: PanelNote[];
  mentions: PanelMention[];
  /** The citations of the record's facts (HSA-230). */
  citations: PanelCitation[];
  /** The record's outside IDs, as the draft edits them (HSA-360). Absent in a draft kept before they were edited here. */
  externalIds?: ExternalIdRow[];
}

/** One past change of the record, for an editor's list (the lyric page's History tab). */
export type PanelChangeLine = ChangeLine;

/** What the panel shows and does not edit: the outside links, and the recent changes where an editor lists them. The show editor leaves `changes` empty: its History tab reads them (HSA-357). */
export interface PanelFacts {
  links: Array<{ system: string; value: string }>;
  changes: PanelChangeLine[];
}

/** The kinds of new row a panel makes, each with its own keys. */
export type PanelKeyKind = "note" | "ref" | "cite" | "external";

/** A change to one panel: the next keys come from `newKey` ("note", "ref", "cite" or "external"). */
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

/** A new note, or a stored note attached here in the draft, leaves the list; a stored attachment stays, marked removed. */
export const removeNote = (panel: DraftPanel, key: string, removed = true): DraftPanel => ({ ...panel, notes: dropRow(panel.notes, key, (n) => n.attachmentId === null, removed) });

/** The shortest text the note search runs on (HSA-358). */
export const NOTE_SEARCH_MIN = 3;

/** A stored note found by its text, to attach to the record (HSA-358). */
export interface FoundNote {
  noteId: number;
  noteRev: number;
  body: string;
  publicMark: boolean;
  /** The records it is attached to now, by name. */
  attachedTo: string[];
}

/**
 * "Attach a note from elsewhere" (HSA-358): the record gets a new attachment of a stored Note. Its
 * text stays the Note's; the save makes only the attachment. A Note the record already has is not
 * attached twice: a removed copy of it is kept again instead.
 */
export function attachNote(panel: DraftPanel, key: string, found: FoundNote): DraftPanel {
  const had = panel.notes.find((n) => n.noteId === found.noteId);
  if (had) return had.removed ? removeNote(panel, had.key, false) : panel;
  const note: PanelNote = { key, noteId: found.noteId, noteRev: found.noteRev, attachmentId: null, body: found.body, publicMark: found.publicMark, elsewhere: found.attachedTo, removed: false };
  return { ...panel, notes: [...panel.notes, note] };
}

/** True for a stored Note attached to the record in the draft, not saved yet. */
export const isAttaching = (note: PanelNote): boolean => note.noteId !== null && note.attachmentId === null;

export const addMention = (panel: DraftPanel, key: string, referenceKindId: number): DraftPanel => ({
  ...panel,
  mentions: [...panel.mentions, { key, id: null, rev: 0, referenceKindId, targetKind: "person", target: null, saidBy: null, certainty: "CONFIRMED", ...NEW_MENTION_FIELDS, removed: false }],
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

/** A new outside ID of the record (HSA-360), with the first system and no value yet. */
export const addExternalId = (panel: DraftPanel, key: string, linkSystemId: number): DraftPanel => ({
  ...panel,
  externalIds: [...(panel.externalIds ?? []), { key, id: null, rev: 0, linkSystemId, value: "", removed: false }],
});

export const patchExternalId = (panel: DraftPanel, key: string, patch: Partial<Pick<ExternalIdRow, "linkSystemId" | "value">>): DraftPanel => ({
  ...panel,
  externalIds: replace<ExternalIdRow>(panel.externalIds ?? [], key, patch),
});

export const removeExternalId = (panel: DraftPanel, key: string, removed = true): DraftPanel => ({ ...panel, externalIds: dropRow(panel.externalIds ?? [], key, (e) => e.id === null, removed) });

/**
 * The changes of the record's outside IDs, one for each row that differs: the edits come from the
 * shared builder of every record editor (`externalIdEdits`). `systems` words a system's ID.
 */
const sameId = (row: ExternalIdRow): string => `${row.linkSystemId}:${row.value.trim()}`;

/** The name of each outside ID, by its system (`externalIdNames`): the form and the review call a row the same. */
export const externalIdRowNames = (rows: readonly ExternalIdRow[], systems: readonly Choice[]) => externalIdNames(rows, (row) => systems.find((s) => s.id === row.linkSystemId)?.label ?? null);

/** The name of each note, by its first words (`noteNames`). A new note stays "the new note" while its text is typed. */
export const panelNoteNames = (notes: readonly PanelNote[]) => noteNames(notes, (note) => (note.noteId === null ? "" : note.body));

/** The name of each mention, by the record it names (`mentionNames`). */
export const panelMentionNames = (mentions: readonly PanelMention[]) => mentionNames(mentions);

function externalIdChanges(entityId: number, base: ExternalIdRow[], work: ExternalIdRow[], where: string, systems: Choice[]): Change[] {
  const baseOf = new Map(base.map((row) => [row.key, row]));
  const system = (id: number) => systems.find((s) => s.id === id)?.label ?? `System ${id}`;
  const rows = (row: ExternalIdRow | undefined): Array<[string, string | null]> => [
    ["System", row ? system(row.linkSystemId) : null],
    ["Value", row ? orNull(row.value) : null],
  ];
  // The database keeps one outside ID for a system and value of a record: a repeat anywhere in the draft is an error.
  const seen = new Map<string, number>();
  for (const row of work) if (!row.removed) seen.set(sameId(row), (seen.get(sameId(row)) ?? 0) + 1);
  const names = externalIdRowNames(work, systems);
  const out: Change[] = [];
  work.forEach((row) => {
    const old = baseOf.get(row.key);
    if ((row.id !== null && !old) || (row.id === null && row.removed)) return;
    const title = `${capitalFirst(names.get(row.key) ?? "the outside ID")} on ${where}`;
    const problems: string[] = [];
    const edits = externalIdEdits(entityId, old ? [old] : [], [row], problems);
    if (edits.length > 0 && !row.removed && seen.get(sameId(row))! > 1) problems.push(`${title} repeats another: the same system and value.`);
    const kind = row.id === null ? "new" : row.removed ? "removed" : "changed";
    if (kind === "changed" && edits.length === 0 && problems.length === 0) return;
    const [was, now] = [rows(old), rows(row.removed ? undefined : row)];
    const lines = diffLines(was.map(([field, before], i) => [field, before, now[i][1]]));
    out.push({ key: row.key, kind, title, lines, edits, needs: [], ...(problems.length > 0 ? { error: problems[0] } : {}) });
  });
  return out;
}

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
  const names = panelNoteNames(work.notes);
  const out: Change[] = [];
  work.notes.forEach((note) => {
    const title = `${capitalFirst(names.get(note.key) ?? "the note")} on ${where}`;
    const body = noteText(note);
    const problem = body === "" ? { error: "Write the note text." } : {};
    const old = baseOf.get(note.key);
    // A stored Note attached here in the draft (HSA-358): the save makes only the attachment.
    if (isAttaching(note)) {
      if (note.removed || old) return;
      const lines = [{ field: "Attached note", before: null, after: body }];
      out.push({ key: note.key, kind: "new", title, lines, edits: [{ op: "create", type: "NoteAttachment", fields: { noteId: note.noteId, entityId } }], needs: [] });
      return;
    }
    if (note.noteId !== null && !old) return;
    // The text of a shared note is one value: one copy makes its update, the other copies make none.
    if (note.noteId !== null && !note.removed && !rules.speaks(note)) return;
    const edits = noteStepEdits(entityId, old && noteStep(old), noteStep(note), old !== undefined && rules.orphan(note, old));
    if (note.noteId === null) {
      if (note.removed) return;
      const lines = [
        { field: "Text", before: null, after: body },
        { field: "Who sees it", before: null, after: whoSees(note.publicMark) },
      ];
      out.push({ key: note.key, kind: "new", title, lines, edits, needs: [], ...problem });
    } else if (note.removed) {
      out.push({ key: note.key, kind: "removed", title, lines: [{ field: "Text", before: old!.body, after: null }], edits, needs: rules.needs(note) });
    } else if (edits.length > 0) {
      const lines = diffLines([
        ["Text", noteText(old!), body],
        ["Who sees it", whoSees(old!.publicMark), whoSees(note.publicMark)],
      ]);
      out.push({ key: note.key, kind: "changed", title, lines, edits, needs: [], ...problem });
    }
  });
  return out;
}

const NO_SPAN: DateSpan = { start: { year: null, month: null, day: null }, end: null };

/** The date box of a mention as a span: one the box cannot read counts as no date (an unread box is an error, or `KEPT_DATE`). */
const mentionSpan = (m: PanelMention): DateSpan => {
  const parsed = parseDateText(m.date);
  return parsed.ok ? parsed.span : NO_SPAN;
};

/**
 * The date columns of a stored date the box cannot read, left as stored (HSA-364). The draft has
 * only the box's text, so this marker stands for the stored columns on both sides of the compare:
 * left as it is, the date is no change; cleared or changed, every date column differs and is
 * written. The marker itself is never written.
 */
const KEPT_DATE: Record<string, unknown> = Object.fromEntries(Object.keys(spanColumns(NO_SPAN)).map((column) => [column, "kept as stored"]));

/**
 * The stored fields of a mention, as the shared save names them (HSA-358: with its date, note,
 * page text and public mark). A new mention leaves out the fields that keep a new record's value.
 * `keptDate`: the box holds the stored date as it was, and the box cannot read it.
 */
function mentionFields(entityId: number, m: PanelMention, keptDate = false): Record<string, unknown> {
  const fields = { fromId: entityId, toId: m.target?.id ?? null, referenceKindId: m.referenceKindId, saidById: m.saidBy?.id ?? null, certainty: m.certainty };
  const dates = keptDate ? KEPT_DATE : spanColumns(mentionSpan(m));
  const more: Record<string, unknown> = { ...dates, dateAsWritten: orNull(m.dateAsWritten), dateCertainty: m.dateCertainty, note: orNull(m.note), ...panelValues(m) };
  if (m.id !== null) return { ...fields, ...more };
  const blank: Record<string, unknown> = { ...spanColumns(mentionSpan(NEW_MENTION_FIELDS as PanelMention)), dateAsWritten: null, dateCertainty: "CONFIRMED", note: null, ...panelValues(NEW_RECORD_PANEL_FIELDS) };
  return { ...fields, ...changedFields(more, blank) };
}

/** A mention's date in words for the review: the box as it will be stored, else the text typed. */
const mentionDate = (m: PanelMention): string | null => {
  const parsed = parseDateText(m.date);
  return orNull(parsed.ok ? dateTextOf(parsed.span) : m.date);
};

/** The review rows of a mention: kind, record, said by, how sure, then (HSA-358) its date, note, page text and who sees it. */
function mentionRows(m: PanelMention, kinds: Choice[]): Array<[string, string | null]> {
  return [
    ["Kind", kinds.find((k) => k.id === m.referenceKindId)?.label ?? `Kind ${m.referenceKindId}`],
    ["Record", m.target?.label ?? null],
    ["Said by", m.saidBy?.label ?? null],
    ["How sure", word(m.certainty)],
    ["Date", mentionDate(m)],
    ["Date as written", orNull(m.dateAsWritten)],
    ["How sure of the date", word(m.dateCertainty)],
    ["Note", orNull(m.note)],
    ...pageRows(m),
  ];
}

/** The rows a new mention lists: its first four, and each later one that differs from a new mention's. */
const MENTION_HEAD = 4;

function mentionLines(old: PanelMention | null, m: PanelMention | null, kinds: Choice[]) {
  const now = m ? mentionRows(m, kinds) : null;
  const was = old ? mentionRows(old, kinds) : null;
  if (was && now) return diffLines(was.map(([field, before], i) => [field, before, now[i][1]]));
  if (was) return diffLines(was.slice(0, MENTION_HEAD).map(([field, before]) => [field, before, null]));
  const blank = mentionRows({ ...m!, ...NEW_MENTION_FIELDS }, kinds);
  return diffLines(now!.map(([field, after], i) => [field, null, i < MENTION_HEAD || after !== blank[i][1] ? after : null]));
}

/** What the panel knows of the other records: how many stored citations a mention's own record has (its panel `ref-<id>`). */
export type CitedCount = (mention: PanelMention) => number;

function mentionChanges(entityId: number, base: DraftPanel | undefined, work: DraftPanel, where: string, kinds: Choice[], cited: CitedCount): Change[] {
  const baseOf = new Map((base?.mentions ?? []).map((m) => [m.key, m]));
  // A stored date the box cannot read, still as stored, is the stored columns: no change. Cleared, it differs and is written.
  const keptDate = (m: PanelMention) => m.id !== null && !parseDateText(m.date).ok && m.date.trim() === (baseOf.get(m.key)?.date ?? "").trim();
  const values = (m: PanelMention) => (m.target === null ? null : mentionFields(entityId, m, keptDate(m)));
  const names = panelMentionNames(work.mentions);
  const out: Change[] = [];
  work.mentions.forEach((mention) => {
    const title = `${capitalFirst(names.get(mention.key) ?? "the mention")} on ${where}`;
    const old = baseOf.get(mention.key);
    const date = parseDateText(mention.date);
    // A date box left as stored is read as stored.
    const dateProblem = !date.ok && !mention.removed && mention.date.trim() !== (old?.date ?? "").trim() ? `Date: ${date.error}` : null;
    const error = mention.target === null && !mention.removed ? "Pick the record it mentions." : dateProblem;
    const problem = error ? { error } : {};
    if (mention.id !== null && !old) return;
    if (mention.id === null && mention.removed) return;
    const kind = mention.id === null ? "new" : mention.removed ? "removed" : "changed";
    // A removed mention goes with what hangs from its own record: its citations.
    const edits = rowEdits("Reference", [mention], old ? [old] : [], values, true).map((edit) => (edit.op === "delete" ? { ...edit, withParts: true as const } : edit));
    if (kind === "changed" && edits.length === 0 && !problem.error) return;
    const count = kind === "removed" ? cited(mention) : 0;
    const also = count === 0 ? [] : [{ field: "Also deleted", before: `${count} ${count === 1 ? "citation" : "citations"}`, after: null }];
    out.push({ key: mention.key, kind, title, lines: [...mentionLines(old ?? null, kind === "removed" ? null : mention, kinds), ...also], edits, needs: [], ...problem });
  });
  return out;
}

/**
 * The changes one panel makes: its notes, its mentions, then its citations. `where` names the record in the
 * titles ("the show", "set 2"); `kinds` gives the words of a mention's kind; `rules` decides, over the
 * whole draft, what a shared note does; `cited` counts the stored citations a removed mention takes;
 * `systems` words the system of an outside ID (HSA-360).
 */
export function panelChanges(base: DraftPanel | undefined, work: DraftPanel, where: string, kinds: Choice[], rules: NoteRules = ALONE, cited: CitedCount = () => 0, systems: Choice[] = []): Change[] {
  return [
    ...noteChanges(work.entityId, base, work, where, rules),
    ...mentionChanges(work.entityId, base, work, where, kinds, cited),
    ...citationChanges(work.entityId, base?.citations ?? [], work.citations, where),
    ...externalIdChanges(work.entityId, base?.externalIds ?? [], work.externalIds ?? [], where, systems),
  ];
}
