/**
 * Where a person or a band appears, grouped by role (HSA-536): the sections of the record's list
 * card, the main role in its kind line ("Person · taper") and the role line under its name
 * ("Recorded 3 shows · 1978–1985 · no page text yet"). Pure: no database, no React. Which links
 * fill each group is in `src/lib/data/people/role-groups.ts`.
 */
import type { PersonRole } from "./roles";

/** The groups, in the order the list card shows them. */
export const ROLE_GROUP_KEYS = ["shows", "recorded", "lineup", "named", "credited", "sang", "bill", "singer", "writtenFor", "authored", "cited", "other"] as const;
export type RoleGroupKey = (typeof ROLE_GROUP_KEYS)[number];

/** The section titles. */
export const ROLE_GROUP_TITLES: Record<RoleGroupKey, string> = {
  shows: "Shows",
  recorded: "Recorded",
  lineup: "Played in the lineup",
  named: "Named in notes or page text",
  credited: "Credited on a song",
  sang: "Sang",
  bill: "On a bill",
  singer: "Default singer of a song",
  writtenFor: "Songs written for the band",
  authored: "Author of a source",
  cited: "Contributed citations",
  other: "Other links",
};

/** The groups a person's card always shows, with "none" when empty (the mockup's four). The others show only when they have rows. */
export const PERSON_GROUPS: readonly RoleGroupKey[] = ["recorded", "lineup", "named", "credited"];
/** The groups a band's card always shows: its shows first. */
export const BAND_GROUPS: readonly RoleGroupKey[] = ["shows"];

/** The role each group gives a person: the people list's roles (`PERSON_ROLES`). */
const GROUP_ROLE: Partial<Record<RoleGroupKey, PersonRole>> = {
  recorded: "taper",
  lineup: "musician",
  bill: "musician",
  sang: "singer",
  singer: "singer",
  credited: "writer",
  authored: "author",
  cited: "contributor",
};

/** One row of a group: a show (its date and place), a song by its title, a record that names this one. */
export interface RoleRow {
  /** Unique in its group. */
  key: string;
  /** The date of a show, or the record's name. */
  label: string;
  /** The place of a show, a credit's kind, the kind of a record: the second column. */
  detail: string;
  /** The record's admin page; null when it has none. */
  href: string | null;
  /** Why the group's count leaves this show out: readers do not see it, or it does not count. */
  tag?: "private" | "not counted";
}

/**
 * What the data layer found for one group: how many count, how many are listed, and the rows (at
 * most `ROWS_SHOWN`). A group of shows lists every show and counts the counted ones (the lists'
 * Shows columns); a tagged row is one the count leaves out.
 */
export interface FoundGroup {
  count: number;
  listed: number;
  rows: RoleRow[];
  /** The years of the first and last shows of a group of shows, from the show index. */
  years?: { first: number | null; last: number | null };
}

export interface RoleGroup extends FoundGroup {
  key: RoleGroupKey;
  title: string;
}

/** The rows a group shows at most; the count still says how many there are. */
export const ROWS_SHOWN = 200;

/** The groups of a record in their order: the ones `always` shown, even empty, and every other group that has a row. */
export function roleGroups(found: Partial<Record<RoleGroupKey, FoundGroup>>, always: readonly RoleGroupKey[]): RoleGroup[] {
  return ROLE_GROUP_KEYS.flatMap((key) => {
    const group = found[key] ?? { count: 0, listed: 0, rows: [] };
    if (!always.includes(key) && group.listed === 0) return [];
    return [{ key, title: ROLE_GROUP_TITLES[key], ...group }];
  });
}

/** What a group's strip says on its right: the count, "none", or "1 counted · 3 listed" when the count leaves rows out. */
export function groupCountWords(group: Pick<RoleGroup, "count" | "listed">): string {
  if (group.listed === 0) return "none";
  return group.listed > group.count ? `${group.count} counted · ${group.listed} listed` : String(group.count);
}

/**
 * The person's main role: the role of the group with the most links, the first in the list's order
 * on a tie; null for a person with no role.
 */
export function mainRole(groups: readonly RoleGroup[]): { role: PersonRole; group: RoleGroup } | null {
  let best: { role: PersonRole; group: RoleGroup } | null = null;
  for (const group of groups) {
    const role = GROUP_ROLE[group.key];
    if (role && group.count > 0 && (best === null || group.count > best.group.count)) best = { role, group };
  }
  return best;
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** What a group says in the role line: "Recorded 3 shows", "Credited on 2 songs". */
const GROUP_PHRASE: Record<RoleGroupKey, (count: number) => string> = {
  shows: (n) => plural(n, "show"),
  recorded: (n) => `Recorded ${plural(n, "show")}`,
  lineup: (n) => `Played at ${plural(n, "show")}`,
  named: (n) => `Named in ${plural(n, "record")}`,
  credited: (n) => `Credited on ${plural(n, "song")}`,
  sang: (n) => `Sang ${plural(n, "song")}`,
  bill: (n) => `On the bill of ${plural(n, "show")}`,
  singer: (n) => `Default singer of ${plural(n, "song")}`,
  writtenFor: (n) => `${plural(n, "song")} written for the band`,
  authored: (n) => `Author of ${plural(n, "source")}`,
  cited: (n) => `Contributed ${plural(n, "citation")}`,
  other: (n) => plural(n, "other link"),
};

/** "1978–1985", one year, or null with no year known. */
function spanWords(years: FoundGroup["years"]): string | null {
  if (!years || (years.first === null && years.last === null)) return null;
  const { first, last } = years;
  return first === null || last === null || first === last ? String(first ?? last) : `${first}–${last}`;
}

/**
 * The group the role line speaks of: the main role's group, else the first group with a count (a
 * person only named in notes: "Named in 2 records"), else none.
 */
export function lineGroup(groups: readonly RoleGroup[]): RoleGroup | null {
  return mainRole(groups)?.group ?? groups.find((group) => group.count > 0) ?? null;
}

/**
 * The role line under a record's name: the group's phrase (`lineGroup`), the years of its shows,
 * and "no page text yet" when the record has none. A record with no links reads "No links yet".
 */
export function roleLine(main: RoleGroup | null, pageText: boolean): string {
  const parts = main ? [GROUP_PHRASE[main.key](main.count), spanWords(main.years)] : ["No links yet"];
  if (!pageText) parts.push("no page text yet");
  return parts.filter((part): part is string => part !== null).join(" · ");
}

/** The kind line of a person's list card: "Person · taper", or "Person" with no role. */
export function personKindLine(groups: readonly RoleGroup[]): string {
  const main = mainRole(groups);
  return main ? `Person · ${main.role}` : "Person";
}

/** The kind line of a band's list card: "Band · one of Hunter's bands", or "Band". */
export function bandKindLine(isHunterBand: boolean): string {
  return isHunterBand ? "Band · one of Hunter's bands" : "Band";
}
