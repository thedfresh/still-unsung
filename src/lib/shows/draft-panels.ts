import { rowInSetWords } from "@/lib/data/wording/record-frame";
import { publicMarkOf } from "@/lib/data/visibility/filters";
import type { SourcePick } from "@/lib/sources/new-source";
import { addCitation, newSourcesCited, type CitationValues, type PanelCitation } from "@/lib/citations/cite";
import { isAttaching, NEW_MENTION_FIELDS, panelChanges, panelMentionNames, type DraftPanel, type NoteRules, type PanelKeyKind, type PanelMention, type PanelNote } from "@/lib/records/record-panel";
import { newKey, numberSegments, type Change, type DraftDoc } from "./draft";
import type { DraftLineupEntry } from "./draft-lineup";
import { recordingWords } from "./draft-recordings";
import type { DraftVocal } from "./draft-vocals";
import type { DraftPortionEntry, DraftRendition } from "./draft-lyrics";
import type { Edit } from "./edit-edits";
import type { EditChoice, ShowEditData } from "./edit-types";
import type { ExternalIdRow } from "@/lib/records/edit-types";

/**
 * The record panels of the show draft (HSA-337): one for the show (key `show`), one for each
 * stored set (`set-<id>`) and one for each stored segment (`seg-<id>`). Each stored bill row
 * (`bill-<id>`), lineup entry (`lu-<id>`) and singer entry (`vo-<id>`) has one too (HSA-346,
 * HSA-352). A new record has no panel until it is saved. Pure: no database, no React.
 */

/** The panels as the stored show has them. */
export function panelsOfData(data: ShowEditData): Record<string, DraftPanel> {
  return Object.fromEntries(
    Object.entries(data.panels).map(([key, panel]) => [key, { entityId: panel.entityId, notes: panel.notes, mentions: panel.mentions, citations: panel.citations, ...(panel.externalIds ? { externalIds: panel.externalIds } : {}) }]),
  );
}

/** Change the panel of one record. `newKey` gives each new note or mention a key unique in the draft. */
export function withPanel(doc: DraftDoc, recordKey: string, change: (panel: DraftPanel, newKey: (kind: PanelKeyKind) => string) => DraftPanel): DraftDoc {
  const panel = doc.panels[recordKey];
  if (!panel) return doc;
  let seq = doc.seq;
  const next = change(panel, (kind) => {
    const made = newKey({ ...doc, seq }, kind);
    seq = made.seq;
    return made.key;
  });
  return { ...doc, seq, panels: shareNotes({ ...doc.panels, [recordKey]: next }, recordKey, panel) };
}

/**
 * Add the same citation, of one fact or of the whole record, to each of these records at once
 * (HSA-359: "Cite ticked…"). A record with no panel, a new row, is left: a citation hangs from a
 * saved record. `citable` says which records take it. A record that already has the same live
 * citation (same fact, support and place) is left, so a repeat adds nothing. The doc is returned
 * unchanged when every record is left.
 */
export function citeEach(doc: DraftDoc, recordKeys: readonly string[], aspect: string | null, values: CitationValues): DraftDoc {
  const place = values.place.trim();
  const { sourceId, recordingId, contributorId } = values.by;
  const viaSourceId = values.by.viaSourceId ?? null;
  const has = (citations: readonly PanelCitation[]) =>
    citations.some((c) => !c.removed && c.aspect === aspect && c.sourceId === sourceId && c.recordingId === recordingId && c.contributorId === contributorId && (c.viaSourceId ?? null) === viaSourceId && c.place.trim() === place);
  return recordKeys.reduce((d, key) => {
    if (!d.panels[key] || has(d.panels[key].citations)) return d;
    return withPanel(d, key, (panel, newKey) => ({ ...panel, citations: addCitation(panel.citations, newKey("cite"), aspect, values) }));
  }, doc);
}

/** The records of these keys that can take a citation now: the stored ones, with a panel. */
export const citable = (doc: DraftDoc, recordKeys: readonly string[]): string[] => recordKeys.filter((key) => !!doc.panels[key]);

/**
 * A shared note is one value in the draft: its text and who sees it are the same in every panel
 * that holds it. After an edit in one panel, every other copy of a changed note takes its value,
 * a removed copy too, so a copy that is restored later holds the same text.
 */
function shareNotes(panels: Record<string, DraftPanel>, recordKey: string, before: DraftPanel): Record<string, DraftPanel> {
  const was = new Map(before.notes.map((n) => [n.key, n]));
  const changed = panels[recordKey].notes.filter((n) => {
    const old = was.get(n.key);
    return n.noteId !== null && !n.removed && old && (old.body !== n.body || old.publicMark !== n.publicMark);
  });
  if (changed.length === 0) return panels;
  const byNote = new Map(changed.map((n) => [n.noteId, n]));
  return Object.fromEntries(
    Object.entries(panels).map(([key, panel]) => [
      key,
      key === recordKey ? panel : { ...panel, notes: panel.notes.map((n) => (byNote.has(n.noteId) ? { ...n, body: byNote.get(n.noteId)!.body, publicMark: byNote.get(n.noteId)!.publicMark } : n)) },
    ]),
  );
}

/** Every note of every panel, in the order of the panels. */
export const allPanelNotes = (doc: DraftDoc): PanelNote[] => Object.values(doc.panels).flatMap((p) => p.notes);
export const allPanelMentions = (doc: DraftDoc): PanelMention[] => Object.values(doc.panels).flatMap((p) => p.mentions);
export const allPanelCitations = (doc: DraftDoc): PanelCitation[] => Object.values(doc.panels).flatMap((p) => p.citations);

/** The new sources the draft's citations name (HSA-407), each once. One typed title gives one source. */
export const newSourcesInDraft = (doc: DraftDoc): SourcePick[] => newSourcesCited(allPanelCitations(doc));
export const allPanelExternalIds = (doc: DraftDoc): ExternalIdRow[] => Object.values(doc.panels).flatMap((p) => p.externalIds ?? []);

/**
 * A singer entry in words: "Invented Singer, harmony on "Song" (set 1)", with its passage or
 * description when it is not the whole row (HSA-353). The editor's cite mark and menu use it too.
 */
export function vocalWords(vocal: DraftVocal, where: string, line?: string): string {
  if (line) return `${line} on ${where}`;
  const part = vocal.passage ? ` (${vocal.passage.label})` : vocal.scopeNote?.trim() ? ` ("${vocal.scopeNote.trim()}")` : "";
  return `${vocal.personLabel ?? "Unknown singer"}, ${vocal.role.toLowerCase()}${part} on ${where}`;
}

/** A passage covered in words (HSA-372): "verse 2 covered on "Song" (set 1)". The editor's ⋯ menu uses it too. */
export const entryWords = (entry: Pick<DraftPortionEntry, "passage">, where: string): string => `${entry.passage.label} covered on ${where}`;

/** A rendition in words (HSA-372): "the rendition "sings a new line" on "Song" (set 1)". */
export const renditionWords = (rendition: Pick<DraftRendition, "description">, where: string): string => `the rendition "${rendition.description.trim() || "no description yet"}" on ${where}`;

/**
 * The records whose panel saves, with the words that name each: the show, each set that stays,
 * each row that stays, and each bill row, lineup entry and singer entry that stays (HSA-346,
 * HSA-352). A deleted record takes its notes, mentions and citations with it: a set or row with
 * its entries, an entry alone (`rowRemoval`).
 */
function livePanels(work: DraftDoc): Map<string, string> {
  const out = new Map<string, string>([["show", "the show"]]);
  const lineup = (entries: DraftLineupEntry[] | undefined, where: string) => {
    for (const entry of entries ?? []) if (!entry.removed) out.set(entry.key, `${entry.personLabel} ${where}`);
  };
  for (const entry of work.bill) if (!entry.removed) out.set(entry.key, `${entry.actName} on the bill`);
  // Each stored recording that stays (HSA-360): its notes, mentions, citations and outside IDs.
  for (const recording of work.recordings ?? []) if (recording.id !== null && !recording.removed) out.set(recording.key, recordingWords(recording));
  lineup(work.lineup, "at the show");
  work.sets
    .filter((set) => !set.removed)
    .forEach((set, index) => {
      out.set(set.key, `set ${index + 1}`);
      lineup(set.lineup, `at set ${index + 1}`);
      const numbers = numberSegments(set.segments);
      for (const segment of set.segments) {
        if (segment.removed) continue;
        const words = rowInSetWords(numbers.get(segment.key)?.number ?? "", segment.workLabel, index + 1);
        out.set(segment.key, words);
        lineup(segment.lineup, `on ${words}`);
        for (const vocal of segment.vocals ?? []) if (!vocal.removed) out.set(vocal.key, vocalWords(vocal, words));
        // HSA-372: each passage covered and each rendition that stays.
        for (const entry of segment.lyrics?.portion ?? []) if (!entry.removed) out.set(entry.key, entryWords(entry, words));
        for (const rendition of segment.lyrics?.renditions ?? []) if (!rendition.removed) out.set(rendition.key, renditionWords(rendition, words));
      }
    });
  return out;
}

const counted = (n: number, one: string, many: string) => (n === 0 ? [] : [`${n} ${n === 1 ? one : many}`]);

/**
 * The removal of a stored bill row, lineup entry or singer entry (`key`). The delete takes what
 * hangs from the entry (`withParts`): a lineup entry's instruments, and the entry's citations,
 * notes, mentions and outside IDs (HSA-346, HSA-352, HSA-360). The save walks them, so no row is left without its
 * record. The base panel holds every stored row, also one the draft removed: "Also deleted" counts
 * them. `line` names the entry; `remove` is the entry's delete.
 */
export function rowRemoval(base: DraftDoc, key: string, title: string, line: Change["lines"][number], remove: { type: string; id: number; rev: number }, work?: DraftDoc): Change {
  const panel = base.panels[key];
  // Notes, mentions and citations the user added in the draft, to an entry that now goes: not saved.
  const draft = work?.panels[key];
  const dropped = draft ? [...counted(draft.notes.filter((n) => n.attachmentId === null && !n.removed).length, "note", "notes"), ...counted(draft.mentions.filter((m) => m.id === null && !m.removed).length, "mention", "mentions"), ...counted(draft.citations.filter((c) => c.id === null && !c.removed).length, "citation", "citations"), ...counted((draft.externalIds ?? []).filter((x) => x.id === null && !x.removed).length, "outside ID", "outside IDs")] : [];
  // A note shared with another record is not deleted: only its link to this entry goes.
  const shared = panel?.notes.filter((n) => n.elsewhere.length > 0).length ?? 0;
  const parts = panel ? [...counted(panel.citations.length, "citation", "citations"), ...counted(panel.notes.length - shared, "note", "notes"), ...counted(panel.mentions.length, "mention", "mentions"), ...counted((panel.externalIds ?? []).length, "outside ID", "outside IDs")] : [];
  const also = [
    ...(parts.length === 0 ? [] : [{ field: "Also deleted", before: parts.join(", "), after: null }]),
    ...(shared === 0 ? [] : [{ field: "Also unlinked", before: `${counted(shared, "note", "notes")[0]}, shared with another record`, after: null }]),
    ...(dropped.length === 0 ? [] : [{ field: "Not saved", before: `${dropped.join(", ")} added in this draft`, after: null }]),
  ];
  const edit: Edit = { op: "delete", ...remove, withParts: true };
  return { key, kind: "removed", title, lines: [line, ...also], edits: [edit], needs: [] };
}

/**
 * What the whole draft decides about the notes that records of the show share (one Note, many
 * attachments). A Note goes only when every attachment of it goes: the removals in the live
 * panels, and the attachments of a deleted set or row, which the delete takes. The last removed
 * live copy carries the Note delete, and the removals, with the deletes that take the rest, save
 * together. The text of a shared note is updated once, by its first copy that stays.
 */
function noteRules(work: DraftDoc, live: Map<string, string>): NoteRules {
  const copies = new Map<number, PanelNote[]>();
  const removed = new Map<number, PanelNote[]>();
  // The stored Notes the draft attaches to another record (HSA-358): such a Note stays.
  const attaching = new Set<number>();
  for (const key of live.keys()) {
    for (const note of work.panels[key]?.notes ?? []) {
      if (isAttaching(note) && !note.removed) attaching.add(note.noteId as number);
      if (note.noteId === null || isAttaching(note)) continue;
      const into = note.removed ? removed : copies;
      into.set(note.noteId, [...(into.get(note.noteId) ?? []), note]);
    }
  }
  // The attachments a delete takes, by Note, and the change that deletes each one.
  const taken = new Map<number, Map<number, string>>();
  const take = (panelKey: string, deleter: string) => {
    for (const note of work.panels[panelKey]?.notes ?? []) {
      if (note.noteId !== null && note.attachmentId !== null) taken.set(note.noteId, (taken.get(note.noteId) ?? new Map()).set(note.attachmentId, deleter));
    }
  };
  // A deleted entry takes its own attachments; a deleted set or row takes those of its entries too.
  const takeEntries = (entries: Array<{ key: string; removed?: boolean }> | undefined, owner: string | null) => {
    for (const entry of entries ?? []) if (owner !== null || entry.removed) take(entry.key, owner ?? entry.key);
  };
  takeEntries(work.bill, null);
  takeEntries(work.recordings, null);
  takeEntries(work.lineup, null);
  for (const set of work.sets) {
    if (set.removed) take(set.key, set.key);
    takeEntries(set.lineup, set.removed ? set.key : null);
    for (const segment of set.segments) {
      const owner = set.removed ? set.key : segment.removed ? segment.key : null;
      if (owner !== null) take(segment.key, owner);
      takeEntries(segment.lineup, owner);
      takeEntries(segment.vocals, owner);
    }
  }
  const attachments = (note: PanelNote) => note.elsewhere.length + 1;
  /** The Note goes when a live removal exists and every attachment of it is removed or taken. */
  const goes = (note: PanelNote) => {
    const own = removed.get(note.noteId as number) ?? [];
    return own.length > 0 && !attaching.has(note.noteId as number) && own.length + (taken.get(note.noteId as number)?.size ?? 0) === attachments(note);
  };
  return {
    orphan: (note, stored) => goes(stored) && removed.get(note.noteId as number)!.at(-1)!.key === note.key,
    needs: (note) => {
      if (note.noteId === null || !goes(note)) return [];
      const others = (removed.get(note.noteId) ?? []).filter((n) => n.key !== note.key).map((n) => n.key);
      return [...others, ...new Set(taken.get(note.noteId)?.values())];
    },
    speaks: (note) => copies.get(note.noteId as number)?.[0]?.key === note.key,
  };
}

/** The panel of a stored mention's own record (HSA-358): it holds the mention's citations. */
export const mentionPanelKey = (mention: Pick<PanelMention, "id">): string => `ref-${mention.id}`;

/** The panels of the stored mentions that stay on a live record, with the words that name each: "the mention of Box of Rain on set 2". */
function mentionPanels(work: DraftDoc, live: Map<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, where] of live) {
    const mentions = work.panels[key]?.mentions ?? [];
    const names = panelMentionNames(mentions);
    for (const mention of mentions) {
      if (mention.id !== null && !mention.removed && work.panels[mentionPanelKey(mention)]) out.set(mentionPanelKey(mention), `${names.get(mention.key) ?? "the mention"} on ${where}`);
    }
  }
  return out;
}

/** The changes of every panel, in the order of the panels. `systems` words the system of an outside ID. */
export function panelsChanges(base: DraftDoc, work: DraftDoc, kinds: EditChoice[], systems: EditChoice[] = []): Change[] {
  const live = livePanels(work);
  const rules = noteRules(work, live);
  const all = new Map([...live, ...mentionPanels(work, live)]);
  // A removed mention takes its stored citations with it.
  const cited = (mention: PanelMention) => (mention.id === null ? 0 : (base.panels[mentionPanelKey(mention)]?.citations.length ?? 0));
  return Object.entries(work.panels).flatMap(([key, panel]) => {
    const where = all.get(key);
    return where === undefined ? [] : panelChanges(base.panels[key], panel, where, kinds, rules, cited, systems);
  });
}

/** The fields a mention holds since HSA-358. */
const pickMentionFields = (m: typeof NEW_MENTION_FIELDS) => ({ date: m.date, dateAsWritten: m.dateAsWritten, dateCertainty: m.dateCertainty, note: m.note, pageText: m.pageText, publicMark: m.publicMark });

/**
 * A draft kept before the panels existed opens with the stored panels. Its show notes, kept as
 * `notes`, become the notes of the show's panel.
 */
export function fillPanels(doc: DraftDoc, stored: DraftDoc): DraftDoc {
  // A draft kept before the citations existed opens with each panel's stored citations.
  // A draft kept before a mention held its date, note, page text and public mark (HSA-358) opens with the stored ones.
  const storedMentions = new Map(allPanelMentions(stored).map((m) => [m.key, m]));
  const mentioned = (panel: DraftPanel): DraftPanel =>
    panel.mentions.every((m) => m.date !== undefined)
      ? panel
      : { ...panel, mentions: panel.mentions.map((m) => (m.date !== undefined ? m : { ...m, ...pickMentionFields(storedMentions.get(m.key) ?? NEW_MENTION_FIELDS) })) };
  // A draft kept before the panels edited outside IDs (HSA-360) opens with the stored ones.
  const linked = (key: string, panel: DraftPanel): DraftPanel => (panel.externalIds || !stored.panels[key]?.externalIds ? panel : { ...panel, externalIds: stored.panels[key].externalIds });
  const cited = (key: string, panel: DraftPanel): DraftPanel => linked(key, mentioned(panel.citations ? panel : { ...panel, citations: stored.panels[key]?.citations ?? [] }));
  // A draft kept before the bill rows, lineup entries, singer entries, mentions and recordings had panels opens with their stored panels.
  const rowPanels = Object.entries(stored.panels).filter(([key]) => /^(bill|lu|vo|ref|rec|pe|rd)-\d+$/.test(key));
  if (doc.panels) return { ...doc, panels: { ...Object.fromEntries(rowPanels), ...Object.fromEntries(Object.entries(doc.panels).map(([key, panel]) => [key, cited(key, panel)])) } };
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

/** The notes, mentions and citations the stored show has and the old base had not, oldest first: what a save created. */
export function createdInPanels(stored: DraftDoc, oldBase: DraftDoc): { notes: PanelNote[]; mentions: PanelMention[]; citations: PanelCitation[]; externalIds: ExternalIdRow[] } {
  const oldNotes = new Set(allPanelNotes(oldBase).map((n) => n.attachmentId));
  const oldMentions = new Set(allPanelMentions(oldBase).map((m) => m.id));
  const oldCitations = new Set(allPanelCitations(oldBase).map((c) => c.id));
  const oldExternalIds = new Set(allPanelExternalIds(oldBase).map((e) => e.id));
  return {
    notes: allPanelNotes(stored).filter((n) => !oldNotes.has(n.attachmentId)).sort((a, b) => a.attachmentId! - b.attachmentId!),
    mentions: allPanelMentions(stored).filter((m) => !oldMentions.has(m.id)).sort((a, b) => a.id! - b.id!),
    citations: allPanelCitations(stored).filter((c) => !oldCitations.has(c.id)).sort((a, b) => a.id! - b.id!),
    externalIds: allPanelExternalIds(stored).filter((e) => !oldExternalIds.has(e.id)).sort((a, b) => a.id! - b.id!),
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
 * A shared note is one value, so every copy of a Note that saved takes its stored text, mark and
 * version, and every copy takes the stored list of the other records it is attached to. The base:
 * the stored panels, with the old base for what did not save (every copy of a Note whose update
 * did not save, so a later save still sees the old version). A record that is gone loses its
 * panel, and a record the save made gets its stored panel.
 */
export function rebasePanels(oldBase: DraftDoc, work: DraftDoc, stored: DraftDoc, r: PanelRebase): { work: Record<string, DraftPanel>; base: Record<string, DraftPanel> } {
  const storedNotes = new Map(allPanelNotes(stored).map((n) => [n.key, n]));
  const storedByNote = new Map(allPanelNotes(stored).map((n) => [n.noteId, n]));
  const storedMentions = new Map(allPanelMentions(stored).map((m) => [m.key, m]));
  const oldNotes = new Map(allPanelNotes(oldBase).map((n) => [n.key, n]));
  const oldByNote = new Map(allPanelNotes(oldBase).map((n) => [n.noteId, n]));
  const oldMentions = new Map(allPanelMentions(oldBase).map((m) => [m.key, m]));
  const storedCitations = new Map(allPanelCitations(stored).map((c) => [c.key, c]));
  const oldCitations = new Map(allPanelCitations(oldBase).map((c) => [c.key, c]));
  const storedExternalIds = new Map(allPanelExternalIds(stored).map((e) => [e.key, e]));
  const oldExternalIds = new Map(allPanelExternalIds(oldBase).map((e) => [e.key, e]));
  const workNotes = allPanelNotes(work).filter((n) => n.noteId !== null && !n.removed);
  // The Notes whose update saved, and the Notes whose update did not.
  const updated = new Set(workNotes.filter((n) => r.saved(n.key)).map((n) => n.noteId));
  const waiting = new Set(workNotes.filter((n) => r.unsaved(n.key)).map((n) => n.noteId));
  const nextWork: Record<string, DraftPanel> = { ...stored.panels };
  for (const [key, panel] of Object.entries(work.panels)) {
    if (!stored.panels[key]) continue;
    const notes = panel.notes
      .filter((n) => !r.gone(n.key))
      .map((n) => {
        const s = r.saved(n.key) ? storedNotes.get(r.remap(n.key)) : undefined;
        const own = s ? { ...n, key: s.key, noteId: s.noteId, noteRev: s.noteRev, attachmentId: s.attachmentId } : n;
        const note = storedByNote.get(own.noteId);
        const fresh = own.noteId !== null && updated.has(own.noteId) && note ? { body: note.body, publicMark: note.publicMark, noteRev: note.noteRev } : {};
        return { ...own, ...fresh, elsewhere: storedNotes.get(own.key)?.elsewhere ?? own.elsewhere };
      });
    const mentions = panel.mentions
      .filter((m) => !r.gone(m.key))
      .map((m) => {
        const s = r.saved(m.key) ? storedMentions.get(r.remap(m.key)) : undefined;
        return s ? { ...m, key: s.key, id: s.id, rev: s.rev } : m;
      });
    const citations = panel.citations
      .filter((c) => !r.gone(c.key))
      .map((c) => {
        const s = r.saved(c.key) ? storedCitations.get(r.remap(c.key)) : undefined;
        return s ? { ...c, key: s.key, id: s.id, rev: s.rev, label: s.label } : c;
      });
    // An outside ID that saved takes the stored key, ID and version (HSA-360).
    const externalIds = (panel.externalIds ?? stored.panels[key].externalIds)
      ?.filter((e) => !r.gone(e.key))
      .map((e) => {
        const s = r.saved(e.key) ? storedExternalIds.get(r.remap(e.key)) : undefined;
        return s ? { ...e, key: s.key, id: s.id, rev: s.rev } : e;
      });
    nextWork[key] = { ...panel, notes, mentions, citations, ...(externalIds ? { externalIds } : {}) };
  }
  const nextBase = Object.fromEntries(
    Object.entries(stored.panels).map(([key, panel]) => [
      key,
      {
        ...panel,
        notes: panel.notes.map((n) => {
          // The text and version of a Note that did not save stay old; the rest of the copy is the stored one.
          // A Note whose update saved takes the stored text and version in every copy, an unsaved removal too.
          const old = waiting.has(n.noteId) ? oldByNote.get(n.noteId) : r.unsaved(n.key) && !updated.has(n.noteId) ? oldNotes.get(n.key) : undefined;
          return old ? { ...n, body: old.body, publicMark: old.publicMark, noteRev: old.noteRev } : n;
        }),
        mentions: panel.mentions.map((m) => (r.unsaved(m.key) ? (oldMentions.get(m.key) ?? m) : m)),
        citations: panel.citations.map((c) => (r.unsaved(c.key) ? (oldCitations.get(c.key) ?? c) : c)),
        ...(panel.externalIds ? { externalIds: panel.externalIds.map((e) => (r.unsaved(e.key) ? (oldExternalIds.get(e.key) ?? e) : e)) } : {}),
      },
    ]),
  );
  return { work: nextWork, base: nextBase };
}
