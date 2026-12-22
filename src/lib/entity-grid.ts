import type { BandGroup } from "@/lib/band-group";
import type { GridSort, GridSpec } from "@/lib/lists/grid";
import { DEFAULT_PLACE_TYPE, type EntityKind, type ListPaneRow } from "@/lib/entity-lists";
import { compareNamedRecords } from "@/lib/order/names";

/**
 * The catalogue lists as one grid each (HSA-548): what each row carries for the chips, the search
 * and the sort, and the spec that filters and sorts the rows. The browser and a record's previous
 * and next links (`indexSteps`) read this one spec. Each flag is worked out on the server by its
 * rule's module (`listEntities`); here the browser only reads it.
 */
export interface EntityGridFacts {
  /** The names the search box matches: the name, other names, a work's match spellings, a key, a place's places it is inside. */
  names: string[];
  /** The last change, in milliseconds: the "Recently changed" order. */
  changed: number;
  /** The public may not see the record (`hiddenWhere`). */
  hidden: boolean;
  /** A place's or a source's kind, in lower case, or "none": the kind chip. */
  kind?: string;
  /** Works: a kind that counts as a song (`songKindWhere`). */
  song?: boolean;
  /** Works: the band groups with a play the Shows column counts ("Played by"). */
  playedBy?: BandGroup[];
  /** Works: a segment whose words are still to do ("Words not done"), at any show. */
  wordsLeft?: boolean;
  /** Works: the band groups with such a segment ("Words not done" with "Played by"). */
  wordsLeftBy?: BandGroup[];
}

/** The chips of each catalogue grid: the address params that the browser filters by. */
export const ENTITY_GRID_CHIPS: Record<EntityKind, readonly string[]> = {
  works: ["works", "group", "wordsNotDone", "notGroomed", "notPublic"],
  people: ["role", "noPageText", "notPublic"],
  bands: ["noPageText", "notPublic"],
  places: ["type", "noPageText", "notPublic"],
  sources: ["type", "notCited", "notPublic"],
};

/** A kind chip's test of a record's kind: "all", "none" (no kind) or one kind's name, in lower case. */
export function kindMatches(wanted: string, kind: string | null | undefined): boolean {
  return wanted === "all" ? true : wanted === "none" ? !kind : kind?.toLowerCase() === wanted;
}

const share = (words: { done: number; of: number } | undefined) => (!words || words.of === 0 ? null : words.done / words.of);
const yes = (on: boolean | undefined) => (on ? 1 : 0);

type Sort = GridSort<ListPaneRow>;
const byName = (key: string): Sort => ({ key, firstDir: "asc", value: (row) => row.name });
const SHOWS: Sort = { key: "shows", firstDir: "desc", value: (row) => row.shows };
const CHANGED: Sort = { key: "changed", firstDir: "desc", value: (row) => row.grid.changed };
const FIRST: Sort = { key: "first", firstDir: "asc", value: (row) => row.facts?.first ?? row.song?.first ?? null };
const LAST: Sort = { key: "last", firstDir: "desc", value: (row) => row.facts?.last ?? row.song?.last ?? null };
const PAGE_TEXT: Sort = { key: "pageText", firstDir: "asc", value: (row) => yes(row.facts?.pageText) };
const KIND: Sort = { key: "kind", firstDir: "asc", value: (row) => row.facts?.kind ?? "" };

/** The sorts of each list: one for each column, by its key, and the last change. */
const SORTS: Record<EntityKind, readonly Sort[]> = {
  works: [
    byName("title"),
    SHOWS,
    FIRST,
    LAST,
    { key: "lyrics", firstDir: "asc", value: (row) => yes(row.song?.lyricsGroomed) },
    { key: "words", firstDir: "asc", value: (row) => share(row.song?.words) },
    { key: "sources", firstDir: "desc", value: (row) => row.song?.citations ?? 0 },
    CHANGED,
  ],
  people: [byName("name"), { key: "roles", firstDir: "asc", value: (row) => (row.facts?.roles ?? []).join(", ") }, SHOWS, FIRST, LAST, PAGE_TEXT, CHANGED],
  bands: [byName("name"), SHOWS, FIRST, LAST, { key: "members", firstDir: "desc", value: (row) => row.facts?.members ?? 0 }, PAGE_TEXT, CHANGED],
  places: [byName("name"), { key: "inside", firstDir: "asc", value: (row) => (row.facts?.inside ?? []).join(", ") }, KIND, SHOWS, PAGE_TEXT, CHANGED],
  sources: [
    byName("name"),
    KIND,
    { key: "creators", firstDir: "asc", value: (row) => (row.facts?.creators ?? []).join("; ") },
    { key: "date", firstDir: "asc", value: (row) => row.facts?.date?.order ?? null },
    { key: "citations", firstDir: "desc", value: (row) => row.facts?.citations ?? 0 },
    CHANGED,
  ],
};

/** True when the row passes every chip of its list. `defaultType`: the kind chip's choice when the address names none. */
function keeps(kind: EntityKind, row: ListPaneRow, chips: Readonly<Record<string, string>>, defaultType: string): boolean {
  const { grid, facts, song } = row;
  if (chips.notPublic === "1" && !grid.hidden) return false;
  if (chips.noPageText === "1" && kind !== "works" && kind !== "sources" && facts?.pageText) return false;
  if (kind === "works") {
    const group = chips.group as BandGroup | undefined;
    if (chips.works !== "all" && !grid.song) return false;
    if (group && !grid.playedBy?.includes(group)) return false;
    // With a band chosen, only that band's segments count as words still to do.
    if (chips.wordsNotDone === "1" && !(group ? grid.wordsLeftBy?.includes(group) : grid.wordsLeft)) return false;
    return chips.notGroomed !== "1" || !song?.lyricsGroomed;
  }
  if (kind === "people") return !chips.role || (facts?.roles ?? []).some((role) => role === chips.role);
  if (kind === "places" || kind === "sources") {
    if (!kindMatches(chips.type || defaultType || "all", grid.kind === "none" ? null : grid.kind)) return false;
    return kind === "places" || chips.notCited !== "1" || (facts?.citations ?? 0) === 0;
  }
  return true;
}

/**
 * The grid of a catalogue list. `defaultType`: the kind chip's choice when the address names none
 * (venues for places, every kind for sources; the list read says which).
 */
export function entityGrid(kind: EntityKind, defaultType = kind === "places" ? DEFAULT_PLACE_TYPE : ""): GridSpec<ListPaneRow> {
  const sorts = SORTS[kind];
  const name = sorts[0].key;
  // The sources open by date (user, 2026-12-22); the other lists by name.
  const defaultSort = kind === "sources" ? "date" : name;
  return {
    sorts,
    defaultSort,
    // A tie goes by name, then by ID, so two records with one name keep one order.
    tie: compareNamedRecords,
    chips: ENTITY_GRID_CHIPS[kind],
    keep: (row, chips) => keeps(kind, row, chips, defaultType),
    names: (row) => row.grid.names,
    // The sorts of the old "Sort by" menu: "name", "name-desc", "recent" and "shows".
    legacySorts: Object.fromEntries([
      ["name", { sort: name, dir: "asc" }],
      ["name-desc", { sort: name, dir: "desc" }],
      ["recent", { sort: "changed", dir: "desc" }],
      ["shows", { sort: "shows", dir: "desc" }],
      ["year", { sort: "date", dir: "asc" }],
    ] as const),
  };
}
