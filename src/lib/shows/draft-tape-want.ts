import { diffLines, type Change } from "@/lib/changes/draft-change";
import { changedFields, orNull } from "@/lib/records/edit-values";
import { newKey, type DraftDoc } from "./draft";
import type { EditTapeWant } from "./edit-types";
import { tapeWantChoiceWords, type TapeWantChoice } from "./tapes-wanted";

/**
 * HSA-628: the show's entry for "Tapes we're looking for" in the show draft. The draft holds a
 * list of at most one entry, so the draft's list machinery (the rebase after a save, an agent's
 * proposal copied in) takes it as it takes a recording. The entry is the curator's choice
 * (Automatic, Always list it, Never list it), a private reason and a public note. An empty entry
 * (Automatic, no note) is not stored: a new one saves nothing, and a stored one is deleted. Pure:
 * no database, no React.
 */

export interface DraftTapeWant {
  /** `tape-<id>` for the stored entry, `tape-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  choice: TapeWantChoice;
  /** PRIVATE: why the curator made a manual choice. Only saved with a manual choice. */
  reason: string;
  /** PUBLIC: Markdown, under the show's row on the tapes page. */
  note: string;
  /** Set by an agent's proposal that deletes the entry (`draft-proposal.ts`). */
  removed?: boolean;
}

/** The draft's list of the stored entry: empty when the show has none. */
export function draftOfTapeWant(row: EditTapeWant | null | undefined): DraftTapeWant[] {
  if (!row) return [];
  return [{ key: `tape-${row.id}`, id: row.id, rev: row.rev, choice: row.choice, reason: row.reason ?? "", note: row.note ?? "", removed: false }];
}

const entriesOf = (doc: DraftDoc): DraftTapeWant[] => doc.tapeWants ?? [];

/** The values the editor shows: the entry's, or Automatic with no reason and no note. */
export function tapeWantOf(doc: DraftDoc): Pick<DraftTapeWant, "choice" | "reason" | "note"> {
  const entry = entriesOf(doc).find((t) => !t.removed);
  return entry ?? { choice: "AUTOMATIC", reason: "", note: "" };
}

/** Change the entry. A show with no entry gets a new one; one an agent's proposal removed comes back. */
export function setTapeWant(doc: DraftDoc, patch: Partial<Pick<DraftTapeWant, "choice" | "reason" | "note">>): DraftDoc {
  const list = entriesOf(doc);
  if (list.length > 0) return { ...doc, tapeWants: list.map((t, i) => (i === 0 ? { ...t, ...patch, removed: false } : t)) };
  const { key, seq } = newKey(doc, "tape");
  return { ...doc, seq, tapeWants: [{ key, id: null, rev: 0, choice: "AUTOMATIC", reason: "", note: "", removed: false, ...patch }] };
}

/**
 * The entry after the ticked changes saved (`rebaseAfterSave`), in the draft and its base. A new
 * entry that saved takes the stored key, ID and version; one whose delete saved goes. A stored
 * entry whose change did not save keeps its old base, so a later save still sees a version conflict.
 */
export function rebaseTapeWants(next: { base: DraftDoc; work: DraftDoc }, oldBase: DraftDoc, stored: DraftDoc, changes: Change[], ticked: ReadonlySet<string>): { base: DraftDoc; work: DraftDoc } {
  const saved = (key: string, kind?: Change["kind"]) => ticked.has(key) && changes.some((c) => c.key === key && (kind === undefined || c.kind === kind));
  const unsaved = (key: string) => changes.some((c) => c.key === key && !ticked.has(c.key));
  const now = entriesOf(stored);
  const made = now.find((t) => !entriesOf(oldBase).some((old) => old.id === t.id));
  const work = entriesOf(next.work)
    .filter((t) => !saved(t.key, "removed"))
    .map((t) => {
      const found = saved(t.key) ? (t.id === null ? made : now.find((s) => s.key === t.key)) : undefined;
      return found ? { ...t, key: found.key, id: found.id, rev: found.rev } : t;
    });
  const base = now.map((t) => (unsaved(t.key) ? (entriesOf(oldBase).find((old) => old.key === t.key) ?? t) : t));
  return { base: { ...next.base, tapeWants: base }, work: { ...next.work, tapeWants: work } };
}

/** A draft kept before the tapes entry was edited here opens with the stored one. */
export const fillTapeWants = (doc: DraftDoc, stored: DraftDoc): DraftDoc => (doc.tapeWants ? doc : { ...doc, tapeWants: stored.tapeWants });

/** The stored columns of an entry. The reason is kept only with a manual choice: the editor hides it for Automatic. */
function tapeWantValues(t: Pick<DraftTapeWant, "choice" | "reason" | "note">): { choice: TapeWantChoice; reason: string | null; note: string | null } {
  return { choice: t.choice, reason: t.choice === "AUTOMATIC" ? null : orNull(t.reason), note: orNull(t.note) };
}

/** True when the entry says nothing the rule does not: Automatic and no note. Such an entry is not stored. */
export const isEmptyTapeWant = (t: Pick<DraftTapeWant, "choice" | "reason" | "note">): boolean => {
  const values = tapeWantValues(t);
  return values.choice === "AUTOMATIC" && values.note === null;
};

/** The review lines of an entry, in the order of its form. The reason is marked private. */
function tapeWantRows(t: Pick<DraftTapeWant, "choice" | "reason" | "note"> | null): Array<[string, string | null]> {
  const values = t ? tapeWantValues(t) : null;
  return [
    ["Tapes page", values ? tapeWantChoiceWords(values.choice) : null],
    ["Reason (private)", values?.reason ?? null],
    ["Note on the tapes page", values?.note ?? null],
  ];
}

const TITLE = "Tapes we're looking for";

/**
 * The change of the entry: a new entry that says something is a create; a stored entry made
 * empty, or removed by an agent's proposal, is a delete; a stored entry that differs is an
 * update of the columns that differ.
 */
export function tapeWantChanges(base: DraftDoc, work: DraftDoc): Change[] {
  const baseOf = new Map(entriesOf(base).map((t) => [t.key, t]));
  const out: Change[] = [];
  for (const t of entriesOf(work)) {
    const gone = t.removed === true || isEmptyTapeWant(t);
    if (t.id === null) {
      if (gone) continue;
      const lines = diffLines(tapeWantRows(t).map(([field, value]) => [field, null, value]));
      out.push({ key: t.key, kind: "new", title: TITLE, lines, edits: [{ op: "create", type: "ShowTapeWant", fields: { showId: work.showId, ...tapeWantValues(t) } }], needs: [] });
      continue;
    }
    const old = baseOf.get(t.key);
    if (!old) continue;
    const before = tapeWantRows(old);
    if (gone) {
      const lines = diffLines(before.map(([field, value]) => [field, value, null]));
      out.push({ key: t.key, kind: "removed", title: TITLE, lines, edits: [{ op: "delete", type: "ShowTapeWant", id: t.id, rev: old.rev }], needs: [] });
      continue;
    }
    const fields = changedFields(tapeWantValues(t), tapeWantValues(old));
    if (Object.keys(fields).length === 0) continue;
    const now = tapeWantRows(t);
    const lines = diffLines(before.map(([field, value], i) => [field, value, now[i][1]]));
    out.push({ key: t.key, kind: "changed", title: TITLE, lines, edits: [{ op: "update", type: "ShowTapeWant", id: t.id, rev: old.rev, fields }], needs: [] });
  }
  return out;
}
