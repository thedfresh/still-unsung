import { deliveryWords } from "@/lib/data/wording/review";
import { newKey, type Change, type DraftDoc, type DraftSegment } from "./draft";
import { rowRemoval } from "./draft-panels";
import { segmentOf, withSegment } from "./draft-segment";
import { diffLines, word } from "@/lib/changes/draft-change";
import { pageUpdate } from "./draft-entry-page";
import type { PanelFields } from "@/lib/records/edit-types";
import type { EditChoice, EditVocal } from "./edit-types";
import { isSongLead, isWholeRow as entryIsWholeRow } from "@/lib/membership/singers";
import { sameVocalEntry } from "@/lib/data/rules/vocal-rules";

/**
 * The vocal entries of a song in the draft (data-model items 33 and 83): who sang, in which role,
 * over which scope (the whole row, one passage of the work, or a short description), and with
 * which delivery when it differs from the row's (HSA-353). A null person is a singer who is not
 * known: not Hunter, not known. Pure functions: no database, no React.
 */

export const VOCAL_ROLES = [
  ["LEAD", "Lead"],
  ["HARMONY", "Harmony"],
  ["BACKING", "Backing"],
] as const;

/** A singer entry of the draft. Its page text and public mark (HSA-358) are in the record footer of its ⋯ panel. */
export interface DraftVocal extends Partial<PanelFields> {
  /** `vo-<id>` for a stored entry, `vo-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  /** Null for a singer who is not known. */
  personId: number | null;
  personLabel: string | null;
  role: string;
  /** This singer's own delivery; null is the row's delivery. */
  delivery: string | null;
  /** The scope: a passage of the work, else a short description (empty while typed); both null for the whole row. */
  passage: EditChoice | null;
  scopeNote: string | null;
  /** A stored entry the user took away. It stays in the list until the draft saves. */
  removed: boolean;
}

/** The scope of an entry: the whole row, a passage, or a short description. */
export type VocalScope = { passage: EditChoice } | { note: string } | null;

export const draftOfVocals = (entries: EditVocal[]): DraftVocal[] =>
  entries.map((entry) => ({
    key: `vo-${entry.id}`,
    id: entry.id,
    rev: entry.rev,
    personId: entry.personId,
    personLabel: entry.personName,
    role: entry.role,
    delivery: entry.delivery,
    passage: entry.passage,
    scopeNote: entry.scopeNote,
    pageText: entry.pageText,
    publicMark: entry.publicMark,
    removed: false,
  }));

/** Every vocal entry of the draft, with the segment that holds it. */
export const allVocals = (doc: DraftDoc): DraftVocal[] => doc.sets.flatMap((set) => set.segments.flatMap((segment) => segment.vocals ?? []));

/** The entries the user has not taken away. */
export const liveVocals = (segment: DraftSegment): DraftVocal[] => (segment.vocals ?? []).filter((vocal) => !vocal.removed);

/** The scope note as stored: a description is trimmed, and an empty one is none. */
export const storedScopeNote = (vocal: Pick<DraftVocal, "scopeNote">): string | null => vocal.scopeNote?.trim() || null;

/** True when the entry covers the whole row as saved: no passage and no description (a blank one saves as none). */
export const isWholeRow = (vocal: Pick<DraftVocal, "passage" | "scopeNote">): boolean => entryIsWholeRow({ passageId: vocal.passage?.id ?? null, scopeNote: vocal.scopeNote });

/** The leads of the whole row: a song may have any number (data-model item 157). */
export const leadsOf = (segment: DraftSegment): DraftVocal[] => liveVocals(segment).filter((vocal) => isSongLead({ role: vocal.role, passageId: vocal.passage?.id ?? null, scopeNote: vocal.scopeNote }));

const withVocals = (doc: DraftDoc, segmentKey: string, change: (vocals: DraftVocal[]) => DraftVocal[]): DraftDoc =>
  withSegment(doc, segmentKey, (segment) => ({ ...segment, vocals: change(segment.vocals ?? []) }));

const patchOne = (doc: DraftDoc, segmentKey: string, key: string, patch: Partial<DraftVocal>) =>
  withVocals(doc, segmentKey, (vocals) => vocals.map((vocal) => (vocal.key === key ? { ...vocal, ...patch } : vocal)));

const dropOrMark = (vocals: DraftVocal[], key: string, removed: boolean) =>
  vocals.flatMap((vocal) => (vocal.key !== key ? [vocal] : vocal.id === null ? [] : [{ ...vocal, removed }]));

type Facts = Pick<DraftVocal, "personId" | "role" | "passage" | "scopeNote">;

/**
 * True when another live entry of the segment is the same person, role and scope (save rule 37: the
 * save refuses it; this is the editor's hint). While the description box is open (a note, even an
 * empty one), the entry is not of the whole row: `saved` reads the note as the save stores it, so
 * an empty description counts as the whole row.
 */
function repeats(doc: DraftDoc, segmentKey: string, key: string | null, after: Facts, saved = false): boolean {
  const facts = (v: Facts) => ({
    personId: v.personId,
    role: v.role,
    passageId: v.passage?.id ?? null,
    scopeNote: saved || v.scopeNote === null || v.scopeNote.trim() !== "" ? v.scopeNote : "\u0000",
  });
  const others = (segmentOf(doc, segmentKey)?.vocals ?? []).filter((v) => !v.removed && v.key !== key);
  return others.some((v) => sameVocalEntry(facts(v), facts(after)));
}

/** True when the entry, as the save stores it (an empty description is the whole row), repeats another entry of the segment. */
export function clashesAsSaved(doc: DraftDoc, segmentKey: string, key: string): boolean {
  const vocal = segmentOf(doc, segmentKey)?.vocals?.find((v) => v.key === key);
  return vocal !== undefined && !vocal.removed && repeats(doc, segmentKey, key, vocal, true);
}

/** A new entry of the whole row, with the row's delivery. No person: a singer who is not known. */
export function addVocal(doc: DraftDoc, segmentKey: string, person: { id: number; label: string } | null, role: string): DraftDoc {
  const { key, seq } = newKey(doc, "vo");
  const entry: DraftVocal = { key, id: null, rev: 0, personId: person?.id ?? null, personLabel: person?.label ?? null, role, delivery: null, passage: null, scopeNote: null, removed: false };
  return withVocals({ ...doc, seq }, segmentKey, (vocals) => [...vocals, entry]);
}

/**
 * A new entry is dropped. A stored entry stays, marked removed, until the draft saves.
 * `removed = false` keeps a stored entry again; the draft is returned unchanged when that would
 * repeat another entry.
 */
export function removeVocal(doc: DraftDoc, segmentKey: string, key: string, removed = true): DraftDoc {
  const vocal = segmentOf(doc, segmentKey)?.vocals?.find((v) => v.key === key);
  if (!removed && vocal && repeats(doc, segmentKey, key, vocal)) return doc;
  return withVocals(doc, segmentKey, (vocals) => dropOrMark(vocals, key, removed));
}

/** The result of adding a singer: the new draft, or why the draft cannot take the singer. */
export type AddedSinger = { doc: DraftDoc } | { refusal: string };

/**
 * Adds a singer of the whole row in a role. A song may have several leads, but one entry for a
 * person in a role. A stored entry the user took away, of the same person (or none), role and
 * scope, comes back instead of a new entry, so its notes, mentions and citations stay (HSA-352).
 */
export function addSinger(doc: DraftDoc, segmentKey: string, person: { id: number; label: string } | null, role: string): AddedSinger {
  const vocals = segmentOf(doc, segmentKey)?.vocals ?? [];
  const same = (vocal: DraftVocal) => vocal.personId === (person?.id ?? null) && vocal.role === role && isWholeRow(vocal);
  if (person && vocals.some((vocal) => !vocal.removed && same(vocal))) return { refusal: `${person.label} is already in the vocals of this song.` };
  const taken = vocals.find((vocal) => vocal.removed && same(vocal));
  return { doc: taken ? patchOne(doc, segmentKey, taken.key, { removed: false }) : addVocal(doc, segmentKey, person, role) };
}

/** The role of an entry. The draft is returned unchanged when the entry would repeat another. */
export function setVocalRole(doc: DraftDoc, segmentKey: string, key: string, role: string): DraftDoc {
  const vocal = segmentOf(doc, segmentKey)?.vocals?.find((v) => v.key === key);
  if (!vocal || repeats(doc, segmentKey, key, { ...vocal, role })) return doc;
  return patchOne(doc, segmentKey, key, { role });
}

/** The scope of an entry: a passage clears the description, and a description the passage. A repeat of another entry is refused. */
export function setVocalScope(doc: DraftDoc, segmentKey: string, key: string, scope: VocalScope): DraftDoc {
  const vocal = segmentOf(doc, segmentKey)?.vocals?.find((v) => v.key === key);
  const patch = scope === null ? { passage: null, scopeNote: null } : "passage" in scope ? { passage: scope.passage, scopeNote: null } : { passage: null, scopeNote: scope.note };
  if (!vocal || repeats(doc, segmentKey, key, { ...vocal, ...patch })) return doc;
  return patchOne(doc, segmentKey, key, patch);
}

/**
 * Types into the description box. Every keystroke is kept, even one that makes the description
 * match another entry's for a moment: the box checks on blur (`clashesAsSaved`) and the save
 * refuses a real repeat (rule 37).
 */
export const typeVocalNote = (doc: DraftDoc, segmentKey: string, key: string, note: string): DraftDoc =>
  patchOne(doc, segmentKey, key, { passage: null, scopeNote: note });

/** This singer's own delivery; null is the row's delivery. */
export const setVocalDelivery = (doc: DraftDoc, segmentKey: string, key: string, delivery: string | null): DraftDoc => patchOne(doc, segmentKey, key, { delivery });

// --- Words ---

const ROLE_WORDS: Record<string, string> = { LEAD: "Lead vocal", HARMONY: "Harmony", BACKING: "Backing" };
export const singerName = (vocal: Pick<DraftVocal, "personLabel">) => vocal.personLabel ?? "Unknown singer";

/** The scope in words: "whole row", the passage's label, or the description in quotes. */
export function scopeWords(vocal: Pick<DraftVocal, "passage" | "scopeNote">): string {
  if (vocal.passage) return `passage: ${vocal.passage.label}`;
  const note = storedScopeNote(vocal);
  return note ? `"${note}"` : "whole row";
}

/** The delivery in words: "as the row", else the wording module's words. */
export const vocalDeliveryWords = (delivery: string | null): string => deliveryWords(delivery) ?? "as the row";

// --- Changes ---

/** Where a segment's entries save: its number, and the change a new segment needs first. Null: its entries do not save. */
export type SegmentPlace = (segment: DraftSegment) => { number: string; words: string; needs: string[] } | null;

/** The stored fields of an entry, as the save takes them. */
const storedFields = (vocal: DraftVocal) => ({ personId: vocal.personId, role: vocal.role, delivery: vocal.delivery, passageId: vocal.passage?.id ?? null, scopeNote: storedScopeNote(vocal) });

/** The lines of the review: role, person, scope and delivery. */
const lineRows = (vocal: DraftVocal): Array<[string, string]> => [
  ["Role", ROLE_WORDS[vocal.role] ?? word(vocal.role)],
  ["Person", singerName(vocal)],
  ["Scope", scopeWords(vocal)],
  ["Delivery", vocalDeliveryWords(vocal.delivery)],
];

/**
 * The changes of the vocal entries, one for each. A song that was deleted, or that has no change of
 * its own yet (a blank row), has none: a delete of the song takes its entries.
 */
export function vocalChanges(base: DraftDoc, work: DraftDoc, placeOf: SegmentPlace): Change[] {
  const baseOf = new Map(allVocals(base).map((vocal) => [vocal.key, vocal]));
  const out: Change[] = [];
  for (const segment of work.sets.filter((set) => !set.removed).flatMap((set) => set.segments)) {
    const found = placeOf(segment);
    if (!found) continue;
    const place = { where: found.words, needs: found.needs };
    const parent = { segmentId: segment.id === null ? { ref: segment.key } : segment.id };
    for (const vocal of segment.vocals ?? []) {
      const scope = isWholeRow(vocal) ? "" : ` (${scopeWords(vocal)})`;
      const title = `${ROLE_WORDS[vocal.role] ?? word(vocal.role)} of ${place.where}: ${singerName(vocal)}${scope}`;
      const old = baseOf.get(vocal.key);
      if (vocal.id === null) {
        const lines = lineRows(vocal).map(([field, after]) => ({ field, before: null, after }));
        const fields = Object.fromEntries(Object.entries(storedFields(vocal)).filter(([field, value]) => value !== null || field === "personId"));
        out.push({ key: vocal.key, kind: "new", title, lines, edits: [{ op: "create", type: "VocalEntry", ref: vocal.key, fields: { ...parent, ...fields } }], needs: place.needs });
        continue;
      }
      if (!old) continue;
      if (vocal.removed) {
        // The entry's citations, notes and mentions go with it (HSA-352).
        out.push(rowRemoval(base, vocal.key, title, { field: "Person", before: singerName(old), after: null }, { type: "VocalEntry", id: vocal.id, rev: old.rev }, work));
        continue;
      }
      const [before, after] = [storedFields(old), storedFields(vocal)];
      // The page text and public mark of the entry's record footer (HSA-358) save in the same update.
      const page = pageUpdate(old, vocal);
      const fields = { ...Object.fromEntries(Object.entries(after).filter(([field, value]) => value !== before[field as keyof typeof before])), ...page.fields };
      if (Object.keys(fields).length === 0) continue;
      const was = lineRows(old);
      const lines = [...diffLines(lineRows(vocal).map(([field, value], i) => [field, was[i][1], value])), ...page.lines];
      out.push({ key: vocal.key, kind: "changed", title, lines, edits: [{ op: "update", type: "VocalEntry", id: vocal.id, rev: old.rev, fields }], needs: [] });
    }
  }
  return out;
}
