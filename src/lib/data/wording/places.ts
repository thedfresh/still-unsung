/**
 * Plain rules and words for the public place pages (HSA-253). Pure: no database, no React.
 *
 * The place tree is country › region › city › venue. A venue is any place where shows happen, so
 * every kind that is not an area is a venue; a place with no kind is a venue too (data-model
 * item 36).
 */

/** The kinds of place that are areas, not venues: the levels above a venue. */
import { certaintyNote } from "./dates";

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
 * A place line as one text: "Lupo's Heartbreak Hotel, Providence, RI". Empty when the line has no
 * part. A certainty follows the venue, the first part: "Hall (probable), Town, ST".
 */
export function placeLineText(parts: readonly { name: string }[], certainty?: string | null): string {
  const note = certaintyNote(certainty);
  return parts.map((part, index) => (index === 0 ? `${part.name}${note}` : part.name)).join(", ");
}

/** The kind of a place in a heading, in sentence case: "Hall", "City". "Place" when it has no kind. */
export function kindText(kind: string | null): string {
  return kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : "Place";
}

interface UseFacts {
  name: string;
  latest: boolean;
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
    return use.latest ? "No show uses it yet. It is the latest name, so a new show gets it by default." : "No show uses it yet.";
  }
  const when = use.shows === 1 || use.first === use.last ? `on ${use.first}` : `from ${use.first} to ${use.last}`;
  return `Used at ${use.shows === 1 ? "one show" : `${use.shows} shows`}, ${when}.`;
}

/**
 * What the place editor says of a name's use, by years (HSA-245): "3 shows use this name, from 1971
 * to 1985." A show with no year adds to the count and to no year. Derived from the shows.
 */
export function nameYearsText(use: { shows: number; firstYear: number | null; lastYear: number | null }): string {
  if (use.shows === 0) return "No show uses this name.";
  const who = use.shows === 1 ? "One show uses" : `${use.shows} shows use`;
  if (use.firstYear === null || use.lastYear === null) return `${who} this name.`;
  return use.firstYear === use.lastYear ? `${who} this name, in ${use.firstYear}.` : `${who} this name, from ${use.firstYear} to ${use.lastYear}.`;
}

interface SummaryFacts {
  name: string;
  kind: string | null;
  isVenue: boolean;
  parent: string | null;
  totalShows: number;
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
  if (facts.totalShows === 0 || !facts.first || !facts.last) return `${what} The archive records no show ${here} yet.`;
  if (facts.totalShows === 1) return `${what} The archive records one show ${here}, on ${facts.first}.`;
  return `${what} The archive records ${facts.totalShows} shows ${here}, from ${facts.first} to ${facts.last}.`;
}
