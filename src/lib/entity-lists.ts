import { z } from "zod";
import { BAND_GROUPS, type BandGroup } from "@/lib/band-group";
import type { WordsProgress } from "@/lib/data/progress/rules";
import type { IndexTag } from "@/lib/data/wording/review";
import { PERSON_ROLES, type PersonRole } from "@/lib/people/roles";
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
  /**
   * Places: a place kind ("venue", "city"…), "all" or "none" (no kind); empty is the default.
   * Sources: a source kind, or "none"; empty is every kind (HSA-532).
   */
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
  // The chips of the people, bands, places and sources lists (HSA-532). Other kinds ignore them.
  /** People: one role ("taper"). An unknown value is ignored. */
  role: z.enum(PERSON_ROLES).optional().catch(undefined),
  /** People, bands and places: only the records with no page text. */
  noPageText: z.enum(["1"]).optional().catch(undefined),
  /** Sources: only the sources that no citation uses. */
  notCited: z.enum(["1"]).optional().catch(undefined),
});

export type EntityListParams = z.infer<typeof entityListParamsSchema>;

/** The chips of a catalogue list (HSA-531, HSA-532), from a parsed address. Each kind reads its own. */
export interface ListFilter {
  /** Works: every work, of any kind; else only the Hunter songs. */
  allKinds: boolean;
  /** Works: "Played by <band>". */
  group?: BandGroup;
  /** Works: "Words not done". */
  wordsNotDone: boolean;
  /** Works: "Lyrics not groomed". */
  notGroomed: boolean;
  /** People: one role. */
  role?: PersonRole;
  /** People, bands and places: "No page text". */
  noPageText: boolean;
  /** Sources: "Not cited yet". */
  notCited: boolean;
}

/** The params of the chips. */
type ChipParams = Pick<EntityListParams, "works" | "group" | "wordsNotDone" | "notGroomed" | "role" | "noPageText" | "notCited">;

/** The chips of a parsed address: the list route, the index and its steps read the same. */
export function listFilterOf(query: Partial<ChipParams>): ListFilter {
  return {
    allKinds: query.works === "all",
    group: query.group,
    wordsNotDone: query.wordsNotDone === "1",
    notGroomed: query.notGroomed === "1",
    role: query.role,
    noPageText: query.noPageText === "1",
    notCited: query.notCited === "1",
  };
}

/** A list as it opens: no chip on, the Hunter songs. */
export const NO_LIST_FILTER: ListFilter = listFilterOf({});

/** A song row's own columns (HSA-531): the years of its first and last play, the lyrics mark, the work left and the citations. */
export interface SongFacts {
  first: number | null;
  last: number | null;
  lyricsGroomed: boolean;
  words: WordsProgress;
  citations: number;
}

/**
 * The own columns of a person, band, place or source row (HSA-532); each kind fills its own.
 * `first` and `last`: the years of the earliest and latest counted show that has a year.
 * `pageText`: the record has page text. `citations`: the citations that use a source.
 */
export interface RecordFacts {
  roles?: PersonRole[];
  first?: number | null;
  last?: number | null;
  members?: number;
  pageText?: boolean;
  /** A place: the names of the places it is inside, nearest first. */
  inside?: string[];
  /** A place's or a source's kind, or null. */
  kind?: string | null;
  /** A source: its creators' names, in order. */
  creators?: string[];
  year?: number | null;
  citations?: number;
}

/** Places list: venues by default (user, 2026-11-27: cities and states are rarely edited). */
export const DEFAULT_PLACE_TYPE = "venue";

/** The kind chip's words for a place kind as the address holds it: "Venues", "Cities", "All places", "No kind set". */
export function placeKindLabel(value: string): string {
  if (value === "all") return "All places";
  if (value === "none") return "No kind set";
  const plural = value.endsWith("y") ? `${value.slice(0, -1)}ies` : `${value}s`;
  return plural.replace(/^./, (c) => c.toUpperCase());
}

/**
 * The kind chip's choice from the address alone, while the list read runs (HSA-532): a kind in
 * force always shows. The one choice is the kind in the address; the read replaces it with every
 * kind. A source kind shows as the address writes it, with a capital ("Tape list").
 */
export function kindChoiceFromAddress(kind: "places" | "sources", type: string): { options: Array<{ value: string; label: string }>; value: string; defaultValue: string } | null {
  if (type === "") return null;
  const label = kind === "places" ? placeKindLabel(type) : type === "none" ? "No kind set" : type.replace(/^./, (c) => c.toUpperCase());
  return { options: [{ value: type, label }], value: type, defaultValue: kind === "places" ? DEFAULT_PLACE_TYPE : "" };
}

export const ENTITIES_PER_PAGE = 50;

/** One row of the list pane, as the browser gets it: no dates, only what the row shows. */
export interface ListPaneRow {
  id: number;
  name: string;
  shows: number | null;
  /** A band row's theme class (`bandThemeClass`): its colour dot, and its tint as the row last opened. */
  theme?: string;
  /** What differs from the usual record: "not public" (HSA-502). */
  tags: IndexTag[];
  /** Works only: the song list's own columns. */
  song?: SongFacts;
  /** People, bands, places and sources: their own columns. */
  facts?: RecordFacts;
}

/** One page of a catalogue list for the list pane (HSA-435). */
export interface ListPaneData {
  rows: ListPaneRow[];
  total: number;
  page: number;
  pageCount: number;
  /** Places and sources: the kind chip's choices and the choice in force. */
  types: { options: Array<{ value: string; label: string }>; value: string; defaultValue: string } | null;
  /** The line after a delete from an editor, for the top of the pane (HSA-402). */
  deleted: { changesetId: number; name: string; goes: readonly string[]; undone: boolean } | null;
}
