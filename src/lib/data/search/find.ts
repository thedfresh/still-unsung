import { getPrisma } from "@/lib/db";
import { pathFor } from "@/lib/data/addresses/paths";
import type { PrismaClient } from "@/generated/prisma/client";
import { parseDate } from "./dates";
import { matchNames, type NameHit, type NameKind } from "./names";
import { browserListOfShows } from "@/lib/data/public/show-list";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { showResults, type ShowResult } from "./shows";
import { dateTarget, PUBLIC_KINDS, suggestionOf, type Suggestion } from "./suggest";

/** The most records of one kind on the results page. */
export const FIND_LIMIT = 20;

/** A found record: its link, and what the best match reads (HSA-678): how its name matched and its slug. */
export type FoundItem = Suggestion & Pick<NameHit, "rank" | "slug">;

export interface FoundGroup {
  kind: NameKind;
  items: FoundItem[];
}

/** Shows found, as slim rows and the facts the pill row filters (HSA-597). */
export interface ShowListing {
  rows: ShowRow[];
  flags: ShowFlags[];
  span: { first: number; last: number } | null;
}

export interface FoundEvent {
  id: number;
  label: string;
  shows: ShowResult[];
  listing: ShowListing;
}

export interface Found {
  /** Set when the text is a date: the link to its page. The shows of that date are in `shows`. */
  date: { words: string; href: string; on: boolean; year: { words: string; href: string } | null } | null;
  /** Records by kind, best first (events are in `events`). */
  groups: FoundGroup[];
  /** Each event whose name matched, with its shows. */
  events: FoundEvent[];
  /** The public shows of a typed date, whether they count or not. */
  shows: ShowResult[];
  /** The shows of a typed date, as slim rows. */
  listing: ShowListing;
}

const NO_LISTING: ShowListing = { rows: [], flags: [], span: null };
const NOTHING: Found = { date: null, groups: [], events: [], shows: [], listing: NO_LISTING };

/**
 * The part of a listing that holds these shows. A show that does not count keeps its notice
 * (canceled, spurious, or Hunter did not perform: `ShowResult.notice`) as its row's status, as
 * the search results showed it before the slim rows.
 */
function listingOf(all: ShowListing, shows: readonly ShowResult[]): ShowListing {
  const notices = new Map(shows.map((show) => [show.id, show.notice]));
  const flags = all.flags.filter((one) => notices.has(one.id));
  const years = flags.flatMap((one) => (one.year === null ? [] : [one.year]));
  const rows = all.rows.filter((row) => notices.has(row.id)).map((row) => ({ ...row, status: notices.get(row.id) ?? row.status }));
  return { rows, flags, span: years.length > 0 ? { first: Math.min(...years), last: Math.max(...years) } : null };
}

/**
 * The results page (`find`). A typed date finds the public shows of that date.
 * Any other text finds records by name, grouped by kind, and the shows of each event whose name
 * matches. Every public show is listed, with a mark when it does not count (item 149). Names and
 * dates only: no word search.
 */
export async function find(text: string, db: PrismaClient = getPrisma()): Promise<Found> {
  if (text.trim() === "") return NOTHING;
  const date = parseDate(text);
  if (date) {
    const shows = await showResults(db, { date });
    const target = dateTarget(text);
    // A month or a day with no show offers its year, when the year has a show (the Dates picker's `yearInstead`).
    const yearHasShows = shows.length === 0 && date.month !== null && (await showResults(db, { date: { year: date.year, month: null, day: null } }, { limit: 1 })).length > 0;
    const year = yearHasShows ? { words: String(date.year), href: pathFor("Show", String(date.year)) ?? "" } : null;
    return { ...NOTHING, date: target && { ...target, year }, shows, listing: listingOf(await browserListOfShows(shows.map((show) => show.id), db), shows) };
  }
  // The limit applies to each kind, so a short text cannot fill the list with one kind.
  const perKind = await Promise.all(PUBLIC_KINDS.map((kind) => matchNames(db, { text, kinds: [kind], viewer: "public", scope: "all", limit: FIND_LIMIT, pagesOnly: true })));
  const hits = perKind.flat();
  const events = hits.filter((hit) => hit.kind === "event").slice(0, FIND_LIMIT);
  const shows = await showResults(db, { eventNames: events.map((event) => event.label) });
  const all = await browserListOfShows(shows.map((show) => show.id), db);
  const groups = PUBLIC_KINDS.filter((kind) => kind !== "event").flatMap((kind) => {
    const items = hits.filter((hit) => hit.kind === kind).slice(0, FIND_LIMIT).map((hit) => ({ ...suggestionOf(hit), rank: hit.rank, slug: hit.slug }));
    return items.length > 0 ? [{ kind, items }] : [];
  });
  return {
    date: null,
    groups,
    events: events.map((event) => {
      const own = shows.filter((show) => show.eventName === event.label);
      return { id: event.id, label: event.label, shows: own, listing: listingOf(all, own) };
    }),
    shows: [],
    listing: NO_LISTING,
  };
}
