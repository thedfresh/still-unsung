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

/** A work as the title rule reads it: its kind's name, and its credits with Hunter marked. */
export interface TitleWork {
  title: string;
  kind: string;
  traditional: boolean;
  credits: readonly (TitleCredit & { isHunter: boolean })[];
}

/** The last name of a person: the stored last name, else the last word of the name. */
export function lastNameOf(credit: Pick<TitleCredit, "name" | "lastName">): string {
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
  return [...new Set(writingCredits(credits).map(lastNameOf))];
}

/** The writing credits: the attributed ones, or the credits as printed when none is attributed. */
function writingCredits<T extends TitleCredit>(credits: readonly T[]): T[] {
  const writing = credits.filter((credit) => WRITING_ROLES.includes(credit.role));
  const attributed = writing.filter((credit) => credit.kind === "ATTRIBUTED");
  return attributed.length > 0 ? attributed : writing;
}

/** Who wrote a work, for the song list's "who wrote it" filter. */
export const WRITER_KINDS = ["hunter", "hunter-and-others", "others", "traditional"] as const;
export type WriterKind = (typeof WRITER_KINDS)[number];

/**
 * Who wrote a work, from the same writing credits as `writerNames`: "traditional" when the work is
 * marked so (item 55), else Hunter alone, Hunter with others, or others only. A work with no
 * writing credit and no traditional mark has no writer kind (null): no filter value finds it.
 */
export function writerKind(work: { traditional: boolean; credits: readonly (TitleCredit & { isHunter: boolean })[] }): WriterKind | null {
  if (work.traditional) return "traditional";
  const writers = writingCredits(work.credits);
  if (writers.length === 0) return null;
  const hunter = writers.some((credit) => credit.isHunter);
  const others = writers.some((credit) => !credit.isHunter);
  return hunter ? (others ? "hunter-and-others" : "hunter") : "others";
}

/**
 * The title of a work in a place where a song is picked from a list of matches: the search
 * results and suggestions, the pickers, the MCP search and the song list. When another work has
 * the same title (`shared`), it adds the same words as the slug (`sharedTitleSlugWords`, item 188),
 * with "song" for Hunter's song, whose slug adds none: "Eagle Mall (song)", "Eagle Mall (suite)",
 * "Talkin' Blues (Melton)", "Jesse James (traditional)". A kind reads in lower case. A unique
 * title stays plain. Setlists, show, song and person pages call nothing here: they keep the plain
 * title.
 */
export function workTitleWithWriters(work: TitleWork, shared: boolean): string {
  if (!shared) return work.title;
  const words = sharedTitleSlugWords(work);
  const kind = work.kind.trim().toLowerCase();
  if (words === null) return `${work.title} (${kind})`;
  return `${work.title} (${words === work.kind ? kind : words})`;
}

/**
 * The words a work's slug adds after its title when another work shares the title (item 188).
 * Hunter's work adds none when it is a song, and its kind otherwise (`eagle-mall-suite`). A
 * traditional work adds "traditional"; a work by others adds its first writer's last name
 * (`talkin-blues-melton`); a work with no writer adds its kind. The caller passes the credits in
 * order and slugifies the words.
 */
export function sharedTitleSlugWords(work: { kind: string; traditional: boolean; credits: readonly (TitleCredit & { isHunter: boolean })[] }): string | null {
  const writer = writerKind(work);
  if (writer === "hunter" || writer === "hunter-and-others") return work.kind.trim().toLowerCase() === "song" ? null : work.kind;
  if (writer === "traditional") return "traditional";
  if (writer === "others") return writerNames(work.credits)[0] ?? work.kind;
  return work.kind;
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
