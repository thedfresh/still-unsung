/**
 * Plain rules and words for the public place pages (HSA-253). Pure: no database, no React.
 *
 * The place tree is country › region › city › venue. A venue is any place where shows happen, so
 * every kind that is not an area is a venue; a place with no kind is a venue too (data-model
 * item 36).
 */

import { dateInSentence, publicCertaintyNote, publicDate, type DateParts } from "./dates";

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

/** The noun of each sort of place, one and many: a list of places inside names them by their sort. */
const PLACE_NOUNS = {
  venue: ["venue", "venues"],
  town: ["town", "towns"],
  region: ["region", "regions"],
  place: ["place", "places"],
} as const;

/** The sort of a place for the heading of a list: a venue, a town, a region, else a place. */
function placeSort(kind: string | null): keyof typeof PLACE_NOUNS {
  if (isVenueKind(kind)) return "venue";
  if (isTownKind(kind)) return "town";
  return kind === "region" ? "region" : "place";
}

/**
 * The heading of the places inside a place (HSA-665): their number and their sort, "15 venues",
 * "3 towns", "1 region". Places of mixed sorts are "places".
 */
export function placesInsideHeading(kinds: readonly (string | null)[]): string {
  const sorts = new Set(kinds.map(placeSort));
  const [one, many] = PLACE_NOUNS[sorts.size === 1 ? [...sorts][0] : "place"];
  return `${kinds.length} ${kinds.length === 1 ? one : many}`;
}

/** The heading over the one show of a place (the size rule `one`, HSA-665). */
export const ONE_SHOW_HEADING = "One show";

/** The heading of the year group of a venue's shows that have no year (HSA-665). */
export const NO_YEAR_HEADING = "Year not known";

/** The table name of one year group of a venue's shows: "Shows in 1978". */
export function yearShowsCaption(year: string): string {
  return year === NO_YEAR_HEADING ? "Shows, year not known" : `Shows in ${year}`;
}

/** After the band of a show that used another name of the venue (HSA-665): "as The Door". */
export function asNameText(name: string): string {
  return `as ${name}`;
}

/** After the band of a venue's show at a place inside the venue (a stage of a campus): "at Main Stage". */
export function atPlaceText(name: string): string {
  return `at ${name}`;
}

/**
 * The words around another name of a place, in the line under its title (HSA-665), from the
 * shows that used it: "Also called" with no show; "Called" with "in 1981" or "from 1981 to
 * 1983". A name used only at shows with no year has no years.
 */
export function otherNameWords(use: { shows: number; firstYear: number | null; lastYear: number | null }): { before: string; after: string | null } {
  if (use.shows === 0) return { before: "Also called", after: null };
  if (use.firstYear === null || use.lastYear === null) return { before: "Called", after: null };
  return { before: "Called", after: use.firstYear === use.lastYear ? `in ${use.firstYear}` : `from ${use.firstYear} to ${use.lastYear}` };
}

/**
 * What joins a name line to the name's note, which keeps the curator's words: a comma before a
 * note that goes on with the sentence ("after its owner changed"), else a full stop.
 */
export function nameNoteJoin(note: string): string {
  return /^[a-z]/.test(note.trim()) ? ", " : ". ";
}

/** The caption of the table of shows at a place. */
export function placeShowsCaption(name: string): string {
  return `Shows at ${name}`;
}

/** For a screen reader, what the count of a place inside opens: "the shows at Invented Hall". */
export function placeShowsOpens(name: string): string {
  return `the shows at ${name}`;
}

/** "12 shows", "1 show", "No shows". */
export function showsText(count: number): string {
  if (count === 0) return "No shows";
  return `${count} ${count === 1 ? "show" : "shows"}`;
}

/**
 * A place line as one text: "Lupo's Heartbreak Hotel, Providence, RI". Empty when the line has no
 * part. A certainty follows the venue, the first part: "Hall (possible), Town, ST".
 */
export function placeLineText(parts: readonly { name: string }[], certainty?: string | null): string {
  const note = publicCertaintyNote(certainty);
  return parts.map((part, index) => (index === 0 ? `${part.name}${note}` : part.name)).join(", ");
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
  /** The first and last show date, as parts: a sentence words them with `dateInSentence`. */
  first: DateParts | null;
  last: DateParts | null;
}

/** The summary paragraph at the top of a place page, built from the data (SEO rules, section 7). */
export function placeSummary(facts: SummaryFacts): string {
  const kind = facts.kind ?? "place";
  const article = /^[aeiou]/i.test(kind) ? "an" : "a";
  const inside = facts.parent ? ` in ${facts.parent}` : "";
  const what = `${facts.name} is ${article} ${kind}${inside}.`;
  const here = facts.isVenue ? "at it" : "there";
  if (facts.totalShows === 0 || !facts.first || !facts.last) return `${what} The archive records no show ${here} yet.`;
  if (facts.totalShows === 1) return `${what} The archive records one show ${here}, ${dateInSentence(facts.first)}.`;
  return `${what} The archive records ${facts.totalShows} shows ${here}, from ${publicDate(facts.first).text} to ${publicDate(facts.last).text}.`;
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
