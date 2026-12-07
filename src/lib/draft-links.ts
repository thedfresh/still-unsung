import { adminHref, lyricsHref } from "@/lib/record-links";
import type { DraftKind } from "@/lib/validation/drafts";

const WORDS: Record<DraftKind, string> = {
  show: "Show",
  work: "Work",
  person: "Person",
  band: "Band",
  place: "Place",
  source: "Source",
  lyrics: "Lyrics of work",
};

const TYPES: Record<Exclude<DraftKind, "lyrics">, string> = { show: "Show", work: "Work", person: "Person", band: "Band", place: "Place", source: "Source" };

/** The list page of a kind, for a draft of a record that is not made yet. */
const LIST_PAGES: Record<DraftKind, string> = {
  show: "/admin/shows",
  work: "/admin/works",
  person: "/admin/people",
  band: "/admin/bands",
  place: "/admin/places",
  source: "/admin/sources",
  lyrics: "/admin/works",
};

const isNew = (key: string) => key.startsWith("new-");

/** What the Drafts tab calls a draft: the editor and the record, in plain words. */
export function draftTitle(kind: DraftKind, key: string): string {
  return isNew(key) ? `New ${WORDS[kind].toLowerCase()}, not saved yet` : `${WORDS[kind]} ${key}`;
}

/** The page that opens the record of a draft. The editor there reads the kept draft. */
export function draftHref(kind: DraftKind, key: string): string {
  if (isNew(key)) return LIST_PAGES[kind];
  const id = Number(key);
  if (kind === "lyrics") return lyricsHref(id);
  return adminHref(TYPES[kind], id) ?? LIST_PAGES[kind];
}
