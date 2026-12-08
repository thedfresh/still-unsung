import { duplicates, idsIn, whereIn, type Check, type Violation } from "./types.ts";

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
  const keyOf = (entry: (typeof entries)[number]) => {
    const key = vocalEntryKey(entry);
    return key === null ? null : `${entry.segmentId}|${key}`;
  };
  return [...duplicates(entries, keyOf).values()].flatMap(([first, ...more]) =>
    more.map((entry): Violation => {
      const who = entry.person?.name ?? `person ${entry.personId}`;
      const message = `Segment ${entry.segmentId} has ${who} twice as ${entry.role.toLowerCase()} on the same part (vocal entries ${first.id} and ${entry.id}): keep one.`;
      return { rule: 37, record: `Segment ${entry.segmentId}`, message };
    }),
  );
};

/**
 * Rule 38 (data-model item 157): a work lists the same default singer once. Its default singers are
 * one scope: the whole song, at every show. An unknown singer (no person) may repeat.
 */
export const duplicateWorkSingers: Check = async (db, scope) => {
  const singers = await db.workSinger.findMany({
    where: { ...whereIn("workId", idsIn(scope, "Work")), personId: { not: null } },
    orderBy: { id: "asc" },
    select: { id: true, workId: true, personId: true, person: { select: { name: true } } },
  });
  return [...duplicates(singers, (singer) => `${singer.workId}|${singer.personId}`).values()].flatMap(([first, ...more]) =>
    more.map((singer): Violation => {
      const who = singer.person?.name ?? `person ${singer.personId}`;
      const message = `Work ${singer.workId} has ${who} twice as a default singer (default singer entries ${first.id} and ${singer.id}): keep one.`;
      return { rule: 38, record: `Work ${singer.workId}`, message };
    }),
  );
};
