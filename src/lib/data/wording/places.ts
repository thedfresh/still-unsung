/**
 * Plain rules and words for the public place pages (HSA-253). Pure: no database, no React.
 *
 * The place tree is country › region › city › venue. A venue is any place where shows happen, so
 * every kind that is not an area is a venue; a place with no kind is a venue too (data-model
 * item 36).
 */

import { publicCertaintyNote } from "./dates";
import { notCountedSentence } from "./people";

/** Why the site shows the name it shows: the curator chose it; no name is chosen; or the chosen name is private. */
export type ShownNameReason = "chosen" | "latest" | "chosen-private";

/**
 * The note on the place editor's Names card (item 194): which name the site shows, and why. `main`
 * is the main public name (`mainPlaceName` of the public names).
 */
export function placeNamesNote(main: string | null, why: ShownNameReason): string {
  if (main === null) return "No name is public, so the site shows no name for this place.";
  if (why === "chosen") return `The site shows "${main}", the main name you chose. The address follows it, and a new show gets it.`;
  if (why === "chosen-private") return `The site shows "${main}", the latest public name, because the main name you chose is private.`;
  return `The site shows "${main}", the latest public name, because no name is chosen as the main name. Choose one with "Main name".`;
}

/** The mark on the name the site shows (`mainPlaceName`), in the Names card. */
export const SHOWN_NAME_MARK = "The name on the site, and the default for new shows.";

/** The mark after the main name in a public place page's list of names, when the place has several (HSA-416, item 194). */
export const MAIN_NAME_MARK = "(the main name)";

/** The Names card's choice of the main name (item 194): its label on each name, and its hint on a name not saved yet. */
export const MAIN_NAME_WORDS = {
  choice: "Main name",
  unsaved: "Save the new name first. Then it can be the main name.",
  notOwn: "The main name is not one of this place's names. Choose one of its names as the main name.",
} as const;

/** Why the name the curator chose as the main name cannot be removed (item 194). */
export function mainNameRemoveWords(name: string): string {
  return `The name "${name}" is the main name, so it cannot be removed. First choose another main name.`;
}

/** The kind line of a place's list card (HSA-537): "Place · theatre · part of Passaic, NJ". */
export function placeCardKind(kind: string | null, partOf: string | null): string {
  return ["Place", kind, partOf ? `part of ${partOf}` : null].filter((part): part is string => !!part).join(" · ");
}

/**
 * The line under a place's name on its list card (HSA-537): "Hunter played here at 2 shows · 1978";
 * "No counted shows here" when shows are listed but none counts; "No shows here yet" with none.
 */
export function placeCardLine(shows: number, years: string | null, listed = shows): string {
  if (shows === 0) return listed === 0 ? "No shows here yet" : "No counted shows here";
  return [`Hunter played here at ${shows} ${shows === 1 ? "show" : "shows"}`, years].filter((part): part is string => !!part).join(" · ");
}

const AREA_KINDS = new Set(["country", "region", "city", "village"]);
const TOWN_KINDS = new Set(["city", "village"]);

export function isVenueKind(kind: string | null): boolean {
  return kind === null || !AREA_KINDS.has(kind);
}

export function isTownKind(kind: string | null): boolean {
  return kind !== null && TOWN_KINDS.has(kind);
}

/** The heading of the places inside a place: a town's are its venues. */
export function placeChildrenHeading(name: string, kind: string | null): string {
  return isTownKind(kind) ? `Venues in ${name}` : `Inside ${name}`;
}

/** The caption of the table of shows at a place. */
export function placeShowsCaption(name: string): string {
  return `Shows at ${name}`;
}

/** "12 shows", "1 show", "No shows". */
export function showsText(count: number): string {
  if (count === 0) return "No shows";
  return `${count} ${count === 1 ? "show" : "shows"}`;
}

/**
 * The first sentence of a record's shows list (item 189): the listed shows and, when some do not
 * count, how many do. "3 shows by Comfort." "14 shows at Rolling Thunder; 2 counted."
 */
export function listedShowsLead(counted: number, listed: number, where: string): string {
  if (listed <= counted) return `${showsText(counted)} ${where}.`;
  return `${showsText(listed)} ${where}; ${counted === 0 ? "none" : counted} counted.`;
}

/** The note under a show total when the list also holds shows that do not count: "1 more listed, not counted". */
export function notCountedNote(counted: number, listed: number): string | undefined {
  return listed > counted ? `${listed - counted} more listed, not counted` : undefined;
}

/**
 * A place line as one text: "Lupo's Heartbreak Hotel, Providence, RI". Empty when the line has no
 * part. A certainty follows the venue, the first part: "Hall (possible), Town, ST".
 */
export function placeLineText(parts: readonly { name: string }[], certainty?: string | null): string {
  const note = publicCertaintyNote(certainty);
  return parts.map((part, index) => (index === 0 ? `${part.name}${note}` : part.name)).join(", ");
}

/** The kind of a place in a heading, in sentence case: "Hall", "City". "Place" when it has no kind. */
export function kindText(kind: string | null): string {
  return kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : "Place";
}

interface UseFacts {
  name: string;
  /** True for the main name (item 194). */
  main: boolean;
  shows: number;
  /** The dates, already in words. */
  first: string | null;
  last: string | null;
}

/**
 * When a name was in use, from the shows (item 81): "The Cellar Door, at 3 shows, from … to …".
 * It never invents a date: a name with no show says so.
 */
export function nameUseText(use: UseFacts): string {
  if (use.shows === 0 || !use.first || !use.last) {
    return use.main ? "No show uses it yet. It is the main name, so a new show gets it by default." : "No show uses it yet.";
  }
  const when = use.shows === 1 || use.first === use.last ? `on ${use.first}` : `from ${use.first} to ${use.last}`;
  return `Used at ${use.shows === 1 ? "one show" : `${use.shows} shows`}, ${when}.`;
}

/** What the shows and the records outside say of one name of a place: the numbers from `nameUse` and the name's links. */
export interface NameUseFacts {
  shows: number;
  /** Of `shows`, those with no name of their own: they take the main name. */
  unnamed?: number;
  firstYear: number | null;
  lastYear: number | null;
}

/**
 * What the place editor says of a name's use, by years (HSA-245): "3 shows use this name, from 1971
 * to 1985." A show with no year adds to the count and to no year. A show with no name of its own
 * counts under the main name, as on the place page, and the line says so.
 */
export function nameYearsText(use: NameUseFacts): string {
  if (use.shows === 0) return "No show uses this name.";
  const who = use.shows === 1 ? "One show uses" : `${use.shows} shows use`;
  const unnamed = use.unnamed ?? 0;
  const own = unnamed === 0 ? "" : unnamed === 1 ? " One has no name of its own, so it takes the main name." : ` ${unnamed} have no name of their own, so they take the main name.`;
  if (use.firstYear === null || use.lastYear === null) return `${who} this name.${own}`;
  return `${use.firstYear === use.lastYear ? `${who} this name, in ${use.firstYear}.` : `${who} this name, from ${use.firstYear} to ${use.lastYear}.`}${own}`;
}

/** What blocks the remove of a name (HSA-245): the shows that use it, and the links that its delete would take. */
export interface NameBlockFacts {
  shows: number;
  unnamed?: number;
  /** How many outside IDs the name holds. */
  outsideIds: number;
  /** The records that mention the name, each named by where it is. */
  mentionedOn: string[];
}

/**
 * Why a name cannot be removed, in words; null when nothing blocks it. The place editor's name
 * card and the save's refusal say it the same way. Outside IDs and mentions would go with the
 * name without a word, so they are listed and must go first (as rule 36 does for a show).
 */
export function nameInUseWords(name: string, use: NameBlockFacts): string | null {
  const found: string[] = [];
  const first: string[] = [];
  const unnamed = use.unnamed ?? 0;
  if (use.shows > 0) {
    found.push(`${use.shows} ${use.shows === 1 ? "show uses" : "shows use"} it${unnamed > 0 ? ` (${unnamed} with no name of their own take the main name)` : ""}`);
    first.push("switch those shows to another name");
  }
  if (use.outsideIds > 0) {
    found.push(`it holds ${use.outsideIds} outside ${use.outsideIds === 1 ? "ID" : "IDs"}`);
    first.push("remove the outside IDs");
  }
  if (use.mentionedOn.length > 0) {
    found.push(`${use.mentionedOn.length} ${use.mentionedOn.length === 1 ? "mention names" : "mentions name"} it (${use.mentionedOn.join("; ")})`);
    first.push("remove the mentions");
  }
  if (found.length === 0) return null;
  return `The name "${name}" cannot be removed: ${found.join(", and ")}. First ${first.join(", and ")}.`;
}

/**
 * The review's line when the main name changes (a new mark, or with no mark a reorder, a removal or
 * a new name): a show with no name of its own shows the main name, so these shows change their name
 * on the place page.
 */
export function mainNameChangeWords(unnamed: number, was: string, now: string): string | null {
  if (unnamed === 0) return null;
  return `${unnamed} ${unnamed === 1 ? "show without its own name will show" : "shows without their own name will show"} "${now}" instead of "${was}".`;
}

interface SummaryFacts {
  name: string;
  kind: string | null;
  isVenue: boolean;
  parent: string | null;
  totalShows: number;
  /** Listed shows that do not count: studio sessions and interviews (item 189). */
  notCounted?: number;
  /** The first and last show date in words. */
  first: string | null;
  last: string | null;
}

/** The summary paragraph at the top of a place page, built from the data (SEO rules, section 7). */
export function placeSummary(facts: SummaryFacts): string {
  const kind = facts.kind ?? "place";
  const article = /^[aeiou]/i.test(kind) ? "an" : "a";
  const inside = facts.parent ? ` in ${facts.parent}` : "";
  const what = `${facts.name} is ${article} ${kind}${inside}.`;
  const here = facts.isVenue ? "at it" : "there";
  const extra = notCountedSentence(facts.totalShows, facts.notCounted ?? 0, here);
  if (facts.totalShows === 0 || !facts.first || !facts.last) return `${what} The archive records no show ${here} yet.${extra}`;
  if (facts.totalShows === 1) return `${what} The archive records one show ${here}, on ${facts.first}.${extra}`;
  return `${what} The archive records ${facts.totalShows} shows ${here}, from ${facts.first} to ${facts.last}.${extra}`;
}

/** The place list's words (HSA-443): its table's name, its search box and its column headings. */
export const PLACE_LIST_WORDS = {
  caption: "Venues",
  search: "Search venues, towns and regions",
  colPlace: "Venue",
  colTown: "Town and region",
  colShows: "Shows",
  colFirst: "First show",
  colLast: "Last show",
  /** The heading over the table, under the browse list. */
  table: "All venues",
  browse: "Browse by place",
  browseIntro: "Open a country, then its regions, towns and venues. The list follows the search and the sort below.",
} as const;

/** The totals line of the place list (HSA-489): "369 venues in 210 towns and 9 countries". */
export function placeTotalsText(totals: { venues: number; towns: number; countries: number }): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return `${n(totals.venues, "venue", "venues")} in ${n(totals.towns, "town", "towns")} and ${n(totals.countries, "country", "countries")}, each with at least one show.`;
}
