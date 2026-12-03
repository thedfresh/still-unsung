import { foldName } from "@/lib/fold-name";

/** The roles that count as writing a work. Arrangement and translation are not writing. */
export const WRITING_ROLES: readonly string[] = ["words", "music"];

/** A credit as the title rule reads it. */
export interface TitleCredit {
  role: string;
  kind: "AS_CREDITED" | "ATTRIBUTED";
  name: string;
  lastName: string | null;
}

/** A work as the title rule reads it. */
export interface TitleWork {
  title: string;
  traditional: boolean;
  credits: readonly TitleCredit[];
}

/** The last name of a person: the stored last name, else the last word of the name. */
function lastNameOf(credit: TitleCredit): string {
  const stored = credit.lastName?.trim();
  if (stored) return stored;
  const words = credit.name.trim().split(/\s+/);
  return words[words.length - 1] ?? credit.name;
}

/**
 * The writers' last names, in credit order, each person once: the attributed writing credits, or
 * the credits as printed when none is attributed (the same rule as the work page). The caller
 * passes the credits in order.
 */
export function writerNames(credits: readonly TitleCredit[]): string[] {
  const writing = credits.filter((credit) => WRITING_ROLES.includes(credit.role));
  const attributed = writing.filter((credit) => credit.kind === "ATTRIBUTED");
  const chosen = attributed.length > 0 ? attributed : writing;
  return [...new Set(chosen.map(lastNameOf))];
}

/**
 * The title of a work in a place where a song is picked from a list of matches: the search
 * results and suggestions, the pickers, the MCP search and the song list. When another work has
 * the same title (`shared`), it adds the writers' last names joined by "/", or "traditional".
 * A shared title with no writers and no traditional mark adds nothing; a unique title stays plain.
 * Setlists, show, song and person pages call nothing here: they keep the plain title.
 */
export function workTitleWithWriters(work: TitleWork, shared: boolean): string {
  if (!shared) return work.title;
  if (work.traditional) return work.title + " (traditional)";
  const writers = writerNames(work.credits);
  return writers.length > 0 ? work.title + " (" + writers.join("/") + ")" : work.title;
}

/**
 * The titles of a list of works that the reader holds in memory (the song list), by work id. Two
 * works share a title when their folded titles are equal (no case, no accents).
 */
export function listTitles<T extends TitleWork & { id: number }>(works: readonly T[]): Map<number, string> {
  const counts = new Map<string, number>();
  for (const work of works) counts.set(foldName(work.title), (counts.get(foldName(work.title)) ?? 0) + 1);
  return new Map(works.map((work) => [work.id, workTitleWithWriters(work, (counts.get(foldName(work.title)) ?? 0) > 1)]));
}
