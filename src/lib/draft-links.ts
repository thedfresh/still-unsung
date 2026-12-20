import { adminHref, GUIDE_PAGES_PATH, lyricsHref } from "@/lib/record-links";
import type { DraftKind } from "@/lib/validation/drafts";

const WORDS: Record<DraftKind, string> = {
  show: "Show",
  work: "Work",
  person: "Person",
  band: "Band",
  place: "Place",
  source: "Source",
  lyrics: "Lyrics of work",
  guide: "Guide page",
};

const TYPES: Record<Exclude<DraftKind, "lyrics">, string> = { show: "Show", work: "Work", person: "Person", band: "Band", place: "Place", source: "Source", guide: "GuidePage" };

/** The list page of a kind, for a draft of a record that is not made yet. */
const LIST_PAGES: Record<DraftKind, string> = {
  show: "/admin/shows",
  work: "/admin/works",
  person: "/admin/people",
  band: "/admin/bands",
  place: "/admin/places",
  source: "/admin/sources",
  lyrics: "/admin/works",
  guide: GUIDE_PAGES_PATH,
};

const isNew = (key: string) => key.startsWith("new-");

/**
 * What the Drafts tab calls a draft: the record's name (`name`, from `listDrafts`), in plain words.
 * The ID stays only as a fallback for a record that no longer exists.
 */
export function draftTitle(kind: DraftKind, key: string, name: string | null = null): string {
  if (isNew(key)) return `New ${WORDS[kind].toLowerCase()}, not saved yet`;
  if (name === null) return kind === "lyrics" ? `Lyrics of work ${key}` : `${WORDS[kind]} ${key}`;
  if (kind === "lyrics") return `Lyrics of ${name}`;
  // A show's name already starts with "Show" (`adminShowName`).
  return kind === "show" ? name : `${WORDS[kind]} ${name}`;
}

/** The page that opens the record of a draft. The editor there reads the kept draft. */
export function draftHref(kind: DraftKind, key: string): string {
  if (isNew(key)) return LIST_PAGES[kind];
  const id = Number(key);
  if (kind === "lyrics") return lyricsHref(id);
  return adminHref(TYPES[kind], id) ?? LIST_PAGES[kind];
}
