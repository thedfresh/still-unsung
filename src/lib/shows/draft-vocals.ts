import { newKey, type Change, type DraftDoc, type DraftSegment } from "./draft";
import { rowRemoval } from "./draft-panels";
import { diffLines, word } from "./draft-words";
import type { EditVocal } from "./edit-types";

/**
 * The vocal entries of a whole song in the draft: the lead singer, harmony and backing
 * (data-model items 33 and 83). An entry for one passage, or with a scope note, belongs to the
 * lyrics screen: the draft never holds it, so a save never touches it. Pure functions: no
 * database, no React.
 */

export const VOCAL_ROLES = [
  ["HARMONY", "Harmony"],
  ["BACKING", "Backing"],
] as const;

export interface DraftVocal {
  /** `vo-<id>` for a stored entry, `vo-new<n>` for a new one. */
  key: string;
  id: number | null;
  rev: number;
  /** Null for a lead singer who is not known. */
  personId: number | null;
  personLabel: string | null;
  role: string;
  /** A stored entry the user took away. It stays in the list until the draft saves. */
  removed: boolean;
}

export const draftOfVocals = (entries: EditVocal[]): DraftVocal[] =>
  entries.map((entry) => ({ key: `vo-${entry.id}`, id: entry.id, rev: entry.rev, personId: entry.personId, personLabel: entry.personName, role: entry.role, removed: false }));

/** Every vocal entry of the draft, with the segment that holds it. */
export const allVocals = (doc: DraftDoc): DraftVocal[] => doc.sets.flatMap((set) => set.segments.flatMap((segment) => segment.vocals ?? []));

/** The entries the user has not taken away. */
export const liveVocals = (segment: DraftSegment): DraftVocal[] => (segment.vocals ?? []).filter((vocal) => !vocal.removed);

/** The lead vocal of the song: the first live lead entry. */
export const leadOf = (segment: DraftSegment): DraftVocal | undefined => liveVocals(segment).find((vocal) => vocal.role === "LEAD");

function withVocals(doc: DraftDoc, segmentKey: string, change: (vocals: DraftVocal[]) => DraftVocal[]): DraftDoc {
  return { ...doc, sets: doc.sets.map((set) => ({ ...set, segments: set.segments.map((segment) => (segment.key === segmentKey ? { ...segment, vocals: change(segment.vocals ?? []) } : segment)) })) };
}

const dropOrMark = (vocals: DraftVocal[], key: string, removed: boolean) =>
  vocals.flatMap((vocal) => (vocal.key !== key ? [vocal] : vocal.id === null ? [] : [{ ...vocal, removed }]));

export function addVocal(doc: DraftDoc, segmentKey: string, person: { id: number; label: string } | null, role: string): DraftDoc {
  const { key, seq } = newKey(doc, "vo");
  const entry: DraftVocal = { key, id: null, rev: 0, personId: person?.id ?? null, personLabel: person?.label ?? null, role, removed: false };
  return withVocals({ ...doc, seq }, segmentKey, (vocals) => [...vocals, entry]);
}

/** A new entry is dropped. A stored entry stays, marked removed, until the draft saves. */
export const removeVocal = (doc: DraftDoc, segmentKey: string, key: string, removed = true): DraftDoc => withVocals(doc, segmentKey, (vocals) => dropOrMark(vocals, key, removed));

/** A song has one whole-song lead at most: another entry cannot become a second lead. */
export function setVocalRole(doc: DraftDoc, segmentKey: string, key: string, role: string): DraftDoc {
  const segment = doc.sets.flatMap((set) => set.segments).find((s) => s.key === segmentKey);
  const lead = segment && leadOf(segment);
  if (role === "LEAD" && lead && lead.key !== key) return doc;
  return withVocals(doc, segmentKey, (vocals) => vocals.map((vocal) => (vocal.key === key ? { ...vocal, role } : vocal)));
}

/**
 * The lead vocal. A person: a stored lead entry of another person is removed and a new entry is
 * made, so the old entry's notes, mentions and citations go with it and the review lists them
 * (HSA-352); an entry not yet saved, or of the same person, stays. No person: the lead entry
 * goes, so the work's default singer applies.
 */
export function setLead(doc: DraftDoc, segmentKey: string, person: { id: number; label: string } | null): DraftDoc {
  const segment = doc.sets.flatMap((set) => set.segments).find((s) => s.key === segmentKey);
  if (!segment) return doc;
  const lead = leadOf(segment);
  if (!person) return lead ? removeVocal(doc, segmentKey, lead.key) : doc;
  if (lead && lead.personId === person.id) return doc;
  // A stored lead of this person that the user took away, then chose again: it comes back with
  // its notes. Any live lead (a new entry, or another stored one) goes in its place.
  const taken = (segment.vocals ?? []).find((vocal) => vocal.role === "LEAD" && vocal.removed && vocal.personId === person.id);
  if (taken) {
    const without = lead ? removeVocal(doc, segmentKey, lead.key) : doc;
    return withVocals(without, segmentKey, (vocals) => vocals.map((vocal) => (vocal.key === taken.key ? { ...vocal, removed: false } : vocal)));
  }
  if (lead && lead.id !== null) return addVocal(removeVocal(doc, segmentKey, lead.key), segmentKey, person, "LEAD");
  if (lead) return withVocals(doc, segmentKey, (vocals) => vocals.map((vocal) => (vocal.key === lead.key ? { ...vocal, personId: person.id, personLabel: person.label } : vocal)));
  return addVocal(doc, segmentKey, person, "LEAD");
}

// --- Changes ---

const ROLE_WORDS: Record<string, string> = { LEAD: "Lead vocal", HARMONY: "Harmony", BACKING: "Backing" };
const nameOf = (vocal: DraftVocal) => vocal.personLabel ?? "Singer not known";

/** Where a segment's entries save: its number, and the change a new segment needs first. Null: its entries do not save. */
export type SegmentPlace = (segment: DraftSegment) => { number: string; needs: string[] } | null;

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
    const place = { where: `segment ${found.number}`, needs: found.needs };
    const parent = { segmentId: segment.id === null ? { ref: segment.key } : segment.id };
    for (const vocal of segment.vocals ?? []) {
      const title = `${ROLE_WORDS[vocal.role] ?? word(vocal.role)} of ${place.where}: ${nameOf(vocal)}`;
      const old = baseOf.get(vocal.key);
      if (vocal.id === null) {
        const lines = [
          { field: "Role", before: null, after: ROLE_WORDS[vocal.role] ?? word(vocal.role) },
          { field: "Person", before: null, after: nameOf(vocal) },
        ];
        out.push({ key: vocal.key, kind: "new", title, lines, edits: [{ op: "create", type: "VocalEntry", ref: vocal.key, fields: { ...parent, personId: vocal.personId, role: vocal.role } }], needs: place.needs });
        continue;
      }
      if (!old) continue;
      if (vocal.removed) {
        // The entry's citations, notes and mentions go with it (HSA-352).
        out.push(rowRemoval(base, vocal.key, title, { field: "Person", before: nameOf(old), after: null }, { type: "VocalEntry", id: vocal.id, rev: old.rev }, work));
        continue;
      }
      const fields: Record<string, unknown> = {};
      if (vocal.personId !== old.personId) fields.personId = vocal.personId;
      if (vocal.role !== old.role) fields.role = vocal.role;
      if (Object.keys(fields).length === 0) continue;
      const lines = diffLines([
        ["Role", ROLE_WORDS[old.role] ?? word(old.role), ROLE_WORDS[vocal.role] ?? word(vocal.role)],
        ["Person", nameOf(old), nameOf(vocal)],
      ]);
      out.push({ key: vocal.key, kind: "changed", title, lines, edits: [{ op: "update", type: "VocalEntry", id: vocal.id, rev: old.rev, fields }], needs: [] });
    }
  }
  return out;
}
