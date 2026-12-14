import { z } from "zod";
import { BAND_GROUPS, type BandGroup } from "@/lib/band-group";
import type { WordsProgress } from "@/lib/data/progress/rules";
import type { IndexTag } from "@/lib/data/wording/review";
import type { NewRecordKindName } from "@/lib/records/new-record";

/**
 * The five catalogue lists of the admin (works, people, bands, places, sources). One config each,
 * one generic page. Shows have their own list page because they sort by date.
 */
export const ENTITY_KINDS = ["works", "people", "bands", "places", "sources"] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

export interface EntityKindConfig {
  kind: EntityKind;
  /** The heading of the list page. */
  plural: string;
  /** For a sentence: "No work matches." */
  singular: string;
  /** The search box label. */
  searchLabel: string;
  /** The kind the list's "New …" button makes (HSA-401), and the word on the button: "New song". */
  newKind: NewRecordKindName;
  newWord: string;
}

export const ENTITY_CONFIGS: Record<EntityKind, EntityKindConfig> = {
  works: { kind: "works", plural: "Works", singular: "work", searchLabel: "Search by title or other name", newKind: "work", newWord: "song" },
  people: { kind: "people", plural: "People", singular: "person", searchLabel: "Search by name, key or other name", newKind: "person", newWord: "person" },
  bands: { kind: "bands", plural: "Bands", singular: "band", searchLabel: "Search by name", newKind: "band", newWord: "band" },
  places: { kind: "places", plural: "Places", singular: "place", searchLabel: "Search by name, or by a city or region it is in", newKind: "place", newWord: "place" },
  sources: { kind: "sources", plural: "Sources", singular: "source", searchLabel: "Search by title, key or other name", newKind: "source", newWord: "source" },
};

export function entityKindOf(text: string): EntityKind | null {
  return (ENTITY_KINDS as readonly string[]).includes(text) ? (text as EntityKind) : null;
}

export const SORTS = ["name", "name-desc", "recent", "shows"] as const;
export type EntitySort = (typeof SORTS)[number];

export const SORT_LABEL: Record<EntitySort, string> = {
  name: "Name, A to Z",
  "name-desc": "Name, Z to A",
  recent: "Recently changed",
  shows: "Most shows",
};

/** The sorts a list offers: "Most shows" only on Places (HSA-435). */
export function sortsOf(kind: EntityKind): EntitySort[] {
  return SORTS.filter((sort) => sort !== "shows" || kind === "places");
}

/** The query string of a list page: a search text, a sort and a page number. Bad values fall back. */
export const entityListParamsSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  sort: z.enum(SORTS).catch("name"),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
  /** Places only: a place kind ("venue", "city"…), "all" or "none" (no kind). Empty: the default. */
  type: z.string().trim().toLowerCase().max(40).catch(""),
  /** Only the records the public may not see (HSA-502, the Public filter of every index). */
  notPublic: z.enum(["1"]).optional().catch(undefined),
  // The song list's chips (HSA-531). Other kinds ignore them.
  /** "all": every work, of any kind. Empty: the Hunter songs (a kind that counts as a song). */
  works: z.enum(["all"]).optional().catch(undefined),
  /** One band group: "Played by <band>". An unknown value is ignored. */
  group: z.enum(BAND_GROUPS).optional().catch(undefined),
  /** Only the songs with a segment whose words are still to do: "Words not done". */
  wordsNotDone: z.enum(["1"]).optional().catch(undefined),
  /** Only the songs whose lyrics the curator has not marked groomed: "Lyrics not groomed". */
  notGroomed: z.enum(["1"]).optional().catch(undefined),
});

export type EntityListParams = z.infer<typeof entityListParamsSchema>;

/** The song list's filters (HSA-531): the chips, from a parsed address. */
export interface WorkFilter {
  /** Every work, of any kind; else only the Hunter songs. */
  allKinds: boolean;
  group?: BandGroup;
  wordsNotDone: boolean;
  notGroomed: boolean;
}

/** The song list's filters of a parsed address: the list route, the index and its steps read the same. */
export function workFilterOf(query: Pick<EntityListParams, "works" | "group" | "wordsNotDone" | "notGroomed">): WorkFilter {
  return { allKinds: query.works === "all", group: query.group, wordsNotDone: query.wordsNotDone === "1", notGroomed: query.notGroomed === "1" };
}

/** A song row's own columns (HSA-531): the years of its first and last play, the lyrics mark, the work left and the citations. */
export interface SongFacts {
  first: number | null;
  last: number | null;
  lyricsGroomed: boolean;
  words: WordsProgress;
  citations: number;
}

/** Places list: venues by default (user, 2026-11-27: cities and states are rarely edited). */
export const DEFAULT_PLACE_TYPE = "venue";

export const ENTITIES_PER_PAGE = 50;

/** One row of the list pane, as the browser gets it: no dates, only what the row shows. */
export interface ListPaneRow {
  id: number;
  name: string;
  detail: string | null;
  shows: number | null;
  /** A band row's colour classes (`bandStripeClass`): the 4 px bar. Other kinds have none. */
  stripe?: string;
  /** What differs from the usual record: "not public" (HSA-502). */
  tags: IndexTag[];
  /** Works only: the song list's own columns. */
  song?: SongFacts;
}

/** One page of a catalogue list for the list pane (HSA-435). */
export interface ListPaneData {
  rows: ListPaneRow[];
  total: number;
  page: number;
  pageCount: number;
  /** Places only: the kind filter's choices and the choice in force. */
  types: { options: Array<{ value: string; label: string }>; value: string; defaultValue: string } | null;
  /** The line after a delete from an editor, for the top of the pane (HSA-402). */
  deleted: { changesetId: number; name: string; goes: readonly string[]; undone: boolean } | null;
}
