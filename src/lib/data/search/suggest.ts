import { getPrisma } from "@/lib/db";
import type { PrismaClient } from "@/generated/prisma/client";
import { pathFor } from "@/lib/data/addresses/paths";
import { dateWords } from "@/lib/data/wording";
import { periodText } from "@/lib/shows/period";
import { parseDate } from "./dates";
import { matchNames, type NameHit, type NameKind } from "./names";

/** The kinds a reader's search looks through, and the record type of each for its address. */
export const PUBLIC_KINDS: readonly NameKind[] = ["work", "person", "band", "place", "event"];
const TYPE_OF: Partial<Record<NameKind, string>> = { work: "Work", person: "Person", band: "Band", place: "Place" };
/** The word for each kind a reader's search finds, in the results page's group headings. */
export const KIND_WORDS: Partial<Record<NameKind, { one: string; many: string }>> = {
  work: { one: "Song", many: "Songs" },
  person: { one: "Person", many: "People" },
  band: { one: "Band", many: "Bands" },
  place: { one: "Place", many: "Places" },
  event: { one: "Event", many: "Events" },
};

/** The most suggestions under the header box. */
export const SUGGEST_LIMIT = 8;

/** The address of the results page for a text. */
export function searchPath(text: string): string {
  return `/search?q=${encodeURIComponent(text)}`;
}

/** A hit as a link: its label and where it leads. An event has no page of its own: it leads to the shows it names. */
export interface Suggestion {
  kind: NameKind;
  /** The word for the kind: "Song", "Person". */
  kindWord: string;
  label: string;
  href: string;
}

export function suggestionOf(hit: NameHit): Suggestion {
  const type = TYPE_OF[hit.kind];
  const href = type ? (pathFor(type, hit.slug) ?? searchPath(hit.label)) : searchPath(hit.label);
  return { kind: hit.kind, kindWord: KIND_WORDS[hit.kind]?.one ?? hit.kind, label: hit.label, href };
}

export interface Suggestions {
  /** Set when the text is a date: the page of that year, month or day. No query runs. */
  date: { words: string; href: string; on: boolean } | null;
  items: Suggestion[];
}

/** The date target of a text, or null when the text is not a date. `on` is true for a full day ("on May 17, 1963"), false for a month or a year ("in May 1963"). */
export function dateTarget(text: string): { words: string; href: string; on: boolean } | null {
  const date = parseDate(text);
  if (!date) return null;
  const period = { from: date, to: date };
  return { words: dateWords(date.year, date.month, date.day) ?? "", on: date.day !== null, href: pathFor("Show", periodText(period)) ?? "" };
}

/**
 * The suggestions for the text typed so far (the header box). A date gives its page and runs no
 * query. A name runs one query on the name rule (`matchNames`) for the best few records: it reads
 * names only, never a pass over the whole archive. The caller is public: private records and
 * match spellings never show.
 */
export async function suggest(text: string, db: PrismaClient = getPrisma()): Promise<Suggestions> {
  const date = dateTarget(text);
  if (date) return { date, items: [] };
  if (text.trim() === "") return { date: null, items: [] };
  const hits = await matchNames(db, { text, kinds: PUBLIC_KINDS, viewer: "public", scope: "all", limit: SUGGEST_LIMIT, pagesOnly: true });
  return { date: null, items: hits.map(suggestionOf) };
}
