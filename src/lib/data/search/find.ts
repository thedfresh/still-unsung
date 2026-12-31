import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { matchRank, type MatchRank } from "@/lib/search/best-match";
import { parseDate } from "./dates";
import { matchNames, type NameHit, type NameKind } from "./names";
import { showResults, type ShowResult } from "./shows";
import { dateTarget, PUBLIC_KINDS, suggestionOf, type Suggestion } from "./suggest";

/** The most records of one group, and the most events, that the results page lists. */
export const FIND_LIMIT = 20;

/** More than the archive holds of any kind: `find` reads every match, so its counts are true. */
const EVERY = 100_000;

/** A found record: its link, its ID and slug, and how the text matched it (`matchRank`). */
export interface FoundItem extends Suggestion, Pick<NameHit, "id" | "slug"> {
  rank: MatchRank;
}

export interface FoundGroup {
  kind: NameKind;
  items: FoundItem[];
}

export interface FoundEvent {
  id: number;
  label: string;
  shows: ShowResult[];
}

export interface Found {
  /** Set when the text is a date: the link to its page. The shows of that date are in `shows`. */
  date: { words: string; href: string; on: boolean } | null;
  /** Every record found, by kind (events are in `events`). */
  groups: FoundGroup[];
  /** The first events whose name matched (`FIND_LIMIT`), each with its shows. */
  events: FoundEvent[];
  /** How many events matched. */
  eventsFound: number;
  /** Every public show of a typed date, whether it counts or not. */
  shows: ShowResult[];
}

const NOTHING: Found = { date: null, groups: [], events: [], eventsFound: 0, shows: [] };

/**
 * The results page (`find`). A typed date finds the public shows of that date.
 * Any other text finds records by name, grouped by kind, and the shows of each event whose name
 * matches. Every public show is listed, with a mark when it does not count (item 149). Names and
 * dates only: no word search. A fixed number of queries, whatever the number of matches.
 */
export async function find(text: string, db: PrismaClient = getPrisma()): Promise<Found> {
  if (text.trim() === "") return NOTHING;
  const date = parseDate(text);
  if (date) return { ...NOTHING, date: dateTarget(text), shows: await showResults(db, { date }, { limit: EVERY }) };
  const names = { text, kinds: PUBLIC_KINDS, viewer: "public", limit: EVERY, pagesOnly: true } as const;
  // The names a public page shows say which records match by a whole name; the other names only find a record.
  const [hits, shown] = await Promise.all([matchNames(db, { ...names, scope: "all" }), matchNames(db, { ...names, scope: "shown" })]);
  const keyOf = (hit: NameHit) => `${hit.kind}-${hit.id}`;
  const whole = new Set(shown.filter((hit) => hit.rank === 0).map(keyOf));
  const events = hits.filter((hit) => hit.kind === "event");
  const listed = events.slice(0, FIND_LIMIT);
  const shows = await showResults(db, { eventNames: listed.map((event) => event.label) }, { limit: EVERY });
  const groups = PUBLIC_KINDS.filter((kind) => kind !== "event").flatMap((kind) => {
    const items = hits.filter((hit) => hit.kind === kind).map((hit) => ({ ...suggestionOf(hit), id: hit.id, slug: hit.slug, rank: matchRank(text, hit.label, whole.has(keyOf(hit))) }));
    return items.length > 0 ? [{ kind, items }] : [];
  });
  return {
    date: null,
    groups,
    events: listed.map((event) => ({ id: event.id, label: event.label, shows: shows.filter((show) => show.eventName === event.label) })),
    eventsFound: events.length,
    shows: [],
  };
}
