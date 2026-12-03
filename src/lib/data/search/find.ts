import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { parseDate } from "./dates";
import { matchNames, type NameKind } from "./names";
import { showResults, type ShowResult } from "./shows";
import { dateTarget, PUBLIC_KINDS, suggestionOf, type Suggestion } from "./suggest";

/** The most records of one kind on the results page. */
export const FIND_LIMIT = 20;

export interface FoundGroup {
  kind: NameKind;
  items: Suggestion[];
}

export interface FoundEvent {
  id: number;
  label: string;
  shows: ShowResult[];
}

export interface Found {
  /** Set when the text is a date: the link to its page. The shows of that date are in `shows`. */
  date: { words: string; href: string } | null;
  /** Records by kind, best first (events are in `events`). */
  groups: FoundGroup[];
  /** Each event whose name matched, with its shows. */
  events: FoundEvent[];
  /** The public shows of a typed date, whether they count or not. */
  shows: ShowResult[];
}

const NOTHING: Found = { date: null, groups: [], events: [], shows: [] };

/**
 * The results page (architecture 2.16, `find`). A typed date finds the public shows of that date.
 * Any other text finds records by name, grouped by kind, and the shows of each event whose name
 * matches. Every public show is listed, with a mark when it does not count (item 149). Names and
 * dates only: no word search (Q10).
 */
export async function find(text: string, db: PrismaClient = getPrisma()): Promise<Found> {
  if (text.trim() === "") return NOTHING;
  const date = parseDate(text);
  if (date) return { ...NOTHING, date: dateTarget(text), shows: await showResults(db, { date }) };
  // The limit applies to each kind, so a short text cannot fill the list with one kind.
  const perKind = await Promise.all(PUBLIC_KINDS.map((kind) => matchNames(db, { text, kinds: [kind], viewer: "public", scope: "all", limit: FIND_LIMIT })));
  const hits = perKind.flat();
  const events = hits.filter((hit) => hit.kind === "event").slice(0, FIND_LIMIT);
  const shows = await showResults(db, { eventNames: events.map((event) => event.label) });
  const groups = PUBLIC_KINDS.filter((kind) => kind !== "event").flatMap((kind) => {
    const items = hits.filter((hit) => hit.kind === kind).slice(0, FIND_LIMIT).map(suggestionOf);
    return items.length > 0 ? [{ kind, items }] : [];
  });
  return {
    date: null,
    groups,
    events: events.map((event) => ({ id: event.id, label: event.label, shows: shows.filter((show) => show.eventName === event.label) })),
    shows: [],
  };
}
