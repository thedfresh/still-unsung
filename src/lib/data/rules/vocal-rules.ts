import { idsIn, whereIn, type Check, type Violation } from "./types.ts";

/**
 * Rule 37 (data-model item 157): the same person, in the same role, on the same scope is not
 * entered twice on one segment. The scope is the whole row, one passage, or one description. A
 * segment may have any number of leads, so this is the only rule on its vocal entries. A singer
 * who is not known (no person) is never "the same person", so unknown singers may repeat.
 * The show editor takes its hint from `sameVocalEntry`.
 */

interface EntryFacts {
  personId: number | null;
  role: string;
  passageId: number | null;
  scopeNote: string | null;
}

/** The scope of an entry as the save stores it: a passage, else a trimmed description, else the whole row. */
export function vocalScopeKey(entry: Pick<EntryFacts, "passageId" | "scopeNote">): string {
  if (entry.passageId !== null) return `passage:${entry.passageId}`;
  const note = entry.scopeNote?.trim().toLowerCase();
  return note ? `note:${note}` : "whole";
}

/** The key two entries share when they are the same entry; null for an unknown singer. */
export function vocalEntryKey(entry: EntryFacts): string | null {
  return entry.personId === null ? null : `${entry.personId}:${entry.role}:${vocalScopeKey(entry)}`;
}

/** True when both entries are the same person, role and scope. */
export function sameVocalEntry(a: EntryFacts, b: EntryFacts): boolean {
  const key = vocalEntryKey(a);
  return key !== null && key === vocalEntryKey(b);
}

export const duplicateVocals: Check = async (db, scope) => {
  const entries = await db.vocalEntry.findMany({
    where: whereIn("segmentId", idsIn(scope, "Segment")),
    orderBy: { id: "asc" },
    select: { id: true, segmentId: true, personId: true, role: true, passageId: true, scopeNote: true, person: { select: { name: true } } },
  });
  const seen = new Map<string, number>();
  const out: Violation[] = [];
  for (const entry of entries) {
    const key = vocalEntryKey(entry);
    if (key === null) continue;
    const at = `${entry.segmentId}|${key}`;
    const first = seen.get(at);
    if (first === undefined) {
      seen.set(at, entry.id);
      continue;
    }
    const who = entry.person?.name ?? `person ${entry.personId}`;
    out.push({
      rule: 37,
      record: `Segment ${entry.segmentId}`,
      message: `Segment ${entry.segmentId} has ${who} twice as ${entry.role.toLowerCase()} on the same part (vocal entries ${first} and ${entry.id}): keep one.`,
    });
  }
  return out;
};
