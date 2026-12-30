import { publicCertaintyWords } from "@/lib/data/wording/dates";
import { lastNameOf, WRITING_ROLES, type TitleCredit } from "./work-title";

/**
 * The "Written by" column of the song list (user, 2026-12-30): the writers' last names, words
 * first, joined by "/": "Hunter/Garcia", "Hunter", "Traditional". Pure: no database, no React.
 */

/** A writing credit as the column reads it: the person's key tells two people apart. */
export interface WriterCredit extends TitleCredit {
  key: string;
  /** How sure the credit is; only an attributed credit carries a doubt. */
  certainty: string;
}

/** One writer in the column: who, the name it shows, and its doubt in words ("possible"), or null. */
export interface WrittenByName {
  key: string;
  name: string;
  label: string;
  doubt: string | null;
}

/** The word of a traditional work in the column. */
export const TRADITIONAL = "Traditional";

/**
 * The writing credits the column reads: the attributed ones, or the printed ones when none is
 * attributed (the rule of `writerNames`). Words first, then music, each in credit order; a person
 * once, at the first role. The caller passes the credits in order.
 */
export function writersOf<T extends WriterCredit>(credits: readonly T[]): T[] {
  const writing = credits.filter((credit) => WRITING_ROLES.includes(credit.role));
  const attributed = writing.filter((credit) => credit.kind === "ATTRIBUTED");
  const pool = attributed.length > 0 ? attributed : writing;
  const ordered = WRITING_ROLES.flatMap((role) => pool.filter((credit) => credit.role === role));
  const seen = new Set<string>();
  return ordered.filter((credit) => !seen.has(credit.key) && seen.add(credit.key));
}

/**
 * The name each writer shows in the list: the last name, or the whole name when another writer of
 * the list has the same last name, so two people never read alike. One map for the whole list.
 */
export function writerLabels(works: readonly { credits: readonly WriterCredit[] }[]): Map<string, string> {
  const people = new Map<string, Pick<TitleCredit, "name" | "lastName">>();
  for (const work of works) for (const credit of writersOf(work.credits)) people.set(credit.key, credit);
  const keysOfLast = new Map<string, Set<string>>();
  for (const [key, person] of people) {
    const last = lastNameOf(person).toLowerCase();
    keysOfLast.set(last, (keysOfLast.get(last) ?? new Set()).add(key));
  }
  return new Map(
    [...people].map(([key, person]) => {
      const shared = (keysOfLast.get(lastNameOf(person).toLowerCase())?.size ?? 0) > 1;
      return [key, shared ? person.name.trim() : lastNameOf(person)];
    }),
  );
}

/**
 * A work's writers for the column, words first: each with its label from `writerLabels` and the
 * doubt of an attributed credit. A traditional work has none and reads `TRADITIONAL`; a work with
 * no writing credit has none and an empty cell.
 */
export function writtenBy(work: { traditional: boolean; credits: readonly WriterCredit[] }, labels: ReadonlyMap<string, string>): WrittenByName[] {
  if (work.traditional) return [];
  return writersOf(work.credits).map((credit) => ({
    key: credit.key,
    name: credit.name,
    label: labels.get(credit.key) ?? lastNameOf(credit),
    doubt: credit.kind === "ATTRIBUTED" ? publicCertaintyWords(credit.certainty) : null,
  }));
}

/** The column as one line of text, for its sort and for plain text: "Hunter/Garcia", "Traditional", "". */
export function writtenByText(work: { traditional: boolean }, names: readonly WrittenByName[]): string {
  if (work.traditional) return TRADITIONAL;
  return names.map((one) => one.label).join("/");
}
