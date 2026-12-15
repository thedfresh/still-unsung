import { bandShowSpans, countedPlayWhere, personShowSpans, songKindWhere,workPageSummaries, type ShowSpan } from "@/lib/data/counting";
import { pageFacts, type EntityRow } from "@/lib/data/entity-facts";
import { personRoleWhere } from "@/lib/data/people/roles";
import { placeCounts } from "@/lib/data/places/tree";
import { shownPlaceName } from "@/lib/data/labels/shown-place-name";
import { lyricsNotGroomedWhere, wordsNotDoneWhere, workWordsNotDoneWhere } from "@/lib/data/progress";
import { groupWhere } from "@/lib/data/shows/list";
import { sourceNotCitedWhere } from "@/lib/data/sources/cited";
import { hasPageText, noPageTextWhere } from "@/lib/data/text/page-text";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { BAND_GROUPS } from "@/lib/band-group";
import { chainOf } from "@/lib/data/places";
import { idsByName } from "@/lib/data/picker";
import { holdsName } from "@/lib/data/search/fold";
import { allOf, hiddenWhere } from "@/lib/data/visibility";
import { kindMatches, type EntityGridFacts } from "@/lib/entity-grid";
import { DEFAULT_PLACE_TYPE, NO_LIST_FILTER, placeKindLabel, type EntityKind, type EntitySort, type ListFilter, type SongFacts } from "@/lib/entity-lists";
import { compareNamedRecords } from "@/lib/order/names";

export type { EntityRow } from "@/lib/data/entity-facts";

export interface EntityList {
  /**
   * Each row says whether the public may not see the record (`hidden`). A work row has its song
   * columns (`song`); a person, band, place or source row its own (`facts`).
   */
  rows: Array<EntityRow & { hidden: boolean; song?: SongFacts; works?: WorkGridFlags }>;
  total: number;
}

/** What the song grid's chips read on a work (HSA-548). */
export type WorkGridFlags = Required<Pick<EntityGridFacts, "song" | "wordsLeft" | "playedBy" | "wordsLeftBy">>;

/**
 * `counted`: read the show counts. A page of the index and the "Most shows" sort need them; a
 * record's previous and next do not. `filter`: the list's chips; each kind reads its own.
 */
type Loader = (db: PrismaClient, q: string, type: string, counted: boolean, filter: ListFilter) => Promise<EntityRow[]>;

/** The `where` of the song list's chips (HSA-531), each from its rule's module, joined in one query. */
async function workFilterWhere(filter: ListFilter, db: PrismaClient): Promise<Prisma.WorkWhereInput[]> {
  const and: Prisma.WorkWhereInput[] = [];
  if (!filter.allKinds) and.push(songKindWhere());
  const group = filter.group !== undefined ? { set: { show: await groupWhere(filter.group, db) } } : null;
  // A play at a show of the band group, on the Shows column's rule (`workPageSummaries`), so a song
  // the chip keeps has a Shows count of at least 1 (HSA-541).
  if (group) and.push({ segments: { some: allOf(countedPlayWhere({ anyKind: true }), group) } });
  // With a band chosen, only that band's segments count as words still to do.
  if (filter.wordsNotDone) and.push(group ? { segments: { some: allOf(wordsNotDoneWhere(), group) } } : workWordsNotDoneWhere());
  if (filter.notGroomed) and.push(lyricsNotGroomedWhere());
  return and;
}

/** The most records a catalogue list's search reads: far above the size of any one kind. */
const LIST_MATCH_LIMIT = 5000;

const match = (q: string) => ({ contains: q, mode: "insensitive" }) as const;

/** The page text of a record, as the list selects it. */
const PAGE_TEXT_SELECT = { entity: { select: { pageText: true } } } as const;

/**
 * The row of a person or band: its Shows, First and Last from the spans (no count when the spans
 * were not read), and whether it has page text.
 */
function spannedRow(row: { id: number; name: string; updatedAt: Date; entity: { pageText: string | null } }, spans: Map<number, ShowSpan> | null, names: string[]): EntityRow {
  const span = spans?.get(row.id);
  return {
    id: row.id,
    name: row.name,
    names,
    updatedAt: row.updatedAt,
    shows: spans ? (span?.shows ?? 0) : null,
    facts: { first: span?.first ?? null, last: span?.last ?? null, pageText: hasPageText(row.entity.pageText) },
  };
}

/** The names of a record, each once: the grid's search matches any of them. */
const namesOf = (...names: ReadonlyArray<string | null | undefined | readonly string[]>): string[] => [...new Set(names.flat().filter((name): name is string => !!name))];

const LOADERS: Record<EntityKind, Loader> = {
  works: async (db, q, _type, counted, filter) => {
    const [names, chips] = await Promise.all([q ? idsByName(db, "work", q, LIST_MATCH_LIMIT) : null, workFilterWhere(filter, db)]);
    const [rows, plays] = await Promise.all([
      db.work.findMany({
        // Other names (shown or not) and match spellings find a work. The row shows the title only.
        where: allOf(names ? { id: { in: names } } : {}, ...chips),
        select: { id: true, title: true, otherNames: true, matchSpellings: true, lyricsGroomed: true, updatedAt: true },
      }),
      // Shows: the count of the work's own page (HSA-531), so a song reads the same number here and there.
      counted ? workPageSummaries(db) : null,
    ]);
    return rows.map((row) => {
      const play = plays?.get(row.id);
      return {
        id: row.id,
        name: row.title,
        names: namesOf(row.title, row.otherNames, row.matchSpellings),
        updatedAt: row.updatedAt,
        shows: plays ? (play?.timesPlayed ?? 0) : null,
        work: { showIds: play?.showIds ?? [], lyricsGroomed: row.lyricsGroomed },
      };
    });
  },
  people: async (db, q, _type, counted, filter) => {
    const found = q ? { OR: [{ id: { in: await idsByName(db, "person", q, LIST_MATCH_LIMIT) } }, { key: match(q) }] } : {};
    const [rows, spans] = await Promise.all([
      db.person.findMany({
        where: allOf(found, filter.role ? personRoleWhere(filter.role) : {}, filter.noPageText ? noPageTextWhere() : {}),
        select: { id: true, name: true, key: true, otherNames: true, updatedAt: true, ...PAGE_TEXT_SELECT },
      }),
      // Shows, First and Last: as the person's public page counts them (HSA-532).
      counted ? personShowSpans(db) : null,
    ]);
    return rows.map((row) => spannedRow(row, spans, namesOf(row.name, row.otherNames, row.key)));
  },
  bands: async (db, q, _type, counted, filter) => {
    const found = q ? { id: { in: await idsByName(db, "band", q, LIST_MATCH_LIMIT) } } : {};
    const [rows, spans] = await Promise.all([
      db.band.findMany({
        where: allOf(found, filter.noPageText ? noPageTextWhere() : {}),
        select: { id: true, name: true, displayName: true, slug: true, isHunterBand: true, updatedAt: true, ...PAGE_TEXT_SELECT },
      }),
      // Shows, First and Last: as the band's public page counts them (HSA-532).
      counted ? bandShowSpans(db) : null,
    ]);
    return rows.map((row) => ({ ...spannedRow(row, spans, namesOf(row.name, row.displayName)), band: { slug: row.slug, isHunterBand: row.isHunterBand } }));
  },
  sources: async (db, q, type, _counted, filter) => {
    // The title and other names find a source (the one name search), and so does its short key.
    const found = q ? { OR: [{ id: { in: await idsByName(db, "source", q, LIST_MATCH_LIMIT) } }, { key: match(q) }] } : {};
    const sources = await db.source.findMany({
      where: allOf(found, filter.notCited ? sourceNotCitedWhere() : {}),
      select: { id: true, title: true, key: true, otherNames: true, dateYear: true, sourceKind: { select: { name: true } }, updatedAt: true },
    });
    // No counting rule counts shows for a source: its row shows no count. Every kind when none is chosen.
    return sources
      .filter((source) => kindMatches(type || "all", source.sourceKind?.name))
      .map(({ id, title, key, otherNames, dateYear, sourceKind, updatedAt }) => ({
        id,
        name: title,
        names: namesOf(title, otherNames, key),
        updatedAt,
        shows: null,
        facts: { kind: sourceKind?.name ?? null, year: dateYear },
      }));
  },
  places: async (db, q, type, counted, filter) => {
    // All places in one query (a few hundred rows): each row shows the places it is inside (city,
    // region, country), and the search also matches them ("Olympia" finds the venues in Olympia).
    // Venues by default; `type` picks another kind, "all" or "none".
    const [rows, counts] = await Promise.all([
      db.place.findMany({
        select: {
          id: true,
          parentId: true,
          updatedAt: true,
          placeKind: { select: { name: true } },
          names: { orderBy: { position: "asc" }, select: { name: true } },
          ...PAGE_TEXT_SELECT,
        },
      }),
      // Shows: at the place and inside it (the place module's roll-up), as its public page counts them (HSA-532).
      counted ? placeCounts(db, "counted") : null,
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const parents = new Map(rows.map((row) => [row.id, row.parentId]));
    // The latest name is the last by position (item 81), as the place editor calls it.
    const nameOf = (row: (typeof rows)[number]) => shownPlaceName(row.names)?.name ?? `Place ${row.id}`;
    const inside = (row: (typeof rows)[number]): string[] =>
      chainOf(parents, row.id).ids.flatMap((id) => {
        const up = byId.get(id);
        return up ? [nameOf(up)] : [];
      });
    const wanted = type || DEFAULT_PLACE_TYPE;
    return rows
      .filter((row) => kindMatches(wanted, row.placeKind?.name) && !(filter.noPageText && hasPageText(row.entity.pageText)))
      .map((row) => ({ row, path: inside(row) }))
      .filter(({ row, path }) => holdsName([...row.names.map((n) => n.name), ...path], q))
      .map(({ row, path }) => ({
        id: row.id,
        name: nameOf(row),
        names: namesOf(row.names.map((n) => n.name), path),
        updatedAt: row.updatedAt,
        shows: counts ? (counts.get(row.id)?.total ?? 0) : null,
        facts: { inside: path, kind: row.placeKind?.name ?? null, pageText: hasPageText(row.entity.pageText) },
      }));
  },
};

/** Put rows in order. Names sort without a leading "The", "A" or "An". */
export function sortRows(rows: EntityRow[], sort: EntitySort): EntityRow[] {
  const copy = [...rows];
  if (sort === "shows") return copy.sort((a, b) => (b.shows ?? 0) - (a.shows ?? 0) || compareNamedRecords(a, b));
  if (sort === "recent") return copy.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || a.id - b.id);
  copy.sort(compareNamedRecords);
  return sort === "name-desc" ? copy.reverse() : copy;
}

/** The IDs of the works that the song list's chips keep, for one set of chips: the chips' own rule (`workFilterWhere`). */
async function workIds(db: PrismaClient, chips: Partial<ListFilter>): Promise<Set<number>> {
  const where = await workFilterWhere({ ...NO_LIST_FILTER, allKinds: true, ...chips }, db);
  return new Set((await db.work.findMany({ where: allOf(...where), select: { id: true } })).map((work) => work.id));
}

/**
 * What the song grid's chips read on each work (HSA-548), each from the chips' own rule: a song
 * kind, "Words not done", and for each band group "Played by" and "Words not done" with it.
 */
async function workGridFlags(db: PrismaClient): Promise<(id: number) => WorkGridFlags> {
  const [song, wordsLeft, ...byGroup] = await Promise.all([
    workIds(db, { allKinds: false }),
    workIds(db, { wordsNotDone: true }),
    ...BAND_GROUPS.flatMap((group) => [workIds(db, { group }), workIds(db, { group, wordsNotDone: true })]),
  ]);
  const groupsWith = (id: number, offset: number) => BAND_GROUPS.filter((_, i) => byGroup[2 * i + offset].has(id));
  return (id) => ({ song: song.has(id), wordsLeft: wordsLeft.has(id), playedBy: groupsWith(id, 0), wordsLeftBy: groupsWith(id, 1) });
}

/**
 * Every record of a catalogue list (HSA-548: the whole list in one grid). One query finds the
 * matches (names only), then the sort runs in code, because the sort ignores a leading article and
 * no column holds that form. Then the rows' own columns (`pageFacts`) and, for the works, the
 * chips' flags: a fixed number of queries, whatever the number of rows.
 */
export async function listEntities(
  kind: EntityKind,
  q: string,
  sort: EntitySort,
  type = "",
  db: PrismaClient = getPrisma(),
  notPublic = false,
  filter: ListFilter = NO_LIST_FILTER,
): Promise<EntityList> {
  const hidden = await hiddenIds(kind, db);
  const rows = await indexRows(kind, { q, sort, type, notPublic, filter }, hidden, true, db);
  const [{ songs, records }, flags] = await Promise.all([pageFacts(kind, db, rows), kind === "works" ? workGridFlags(db) : null]);
  return {
    total: rows.length,
    rows: rows.map((row) => ({ ...row, hidden: hidden.has(row.id), song: songs?.get(row.id), facts: records?.get(row.id) ?? row.facts, works: flags?.(row.id) })),
  };
}

/** The filters and sort of a catalogue index, as its address holds them. */
export interface EntityIndexQuery {
  q: string;
  sort: EntitySort;
  type: string;
  notPublic: boolean;
  /** The list's chips (HSA-531, HSA-532); the list as it opens when absent. */
  filter?: ListFilter;
}

/** Every row of an index in its order, over all its pages. The Public filter (HSA-502) keeps only the records in `hidden`. */
async function indexRows(kind: EntityKind, query: EntityIndexQuery, hidden: Set<number> | null, counted: boolean, db: PrismaClient): Promise<EntityRow[]> {
  const loaded = await LOADERS[kind](db, query.q, query.type, counted, query.filter ?? NO_LIST_FILTER);
  return sortRows(query.notPublic && hidden ? loaded.filter((row) => hidden.has(row.id)) : loaded, query.sort);
}

/** The IDs of the records of a kind that the public may not see: one query, by the visibility rule. */
async function hiddenIds(kind: EntityKind, db: PrismaClient): Promise<Set<number>> {
  const delegate = db[DELEGATE[kind]] as unknown as { findMany(args: object): Promise<Array<{ id: number }>> };
  return new Set((await delegate.findMany({ where: hiddenWhere(DELEGATE[kind]), select: { id: true } })).map((row) => row.id));
}

/** The kind of a place in the places index's kind filter: its own kind's name, or "none". */
export async function placeTypeOf(id: number, db: PrismaClient = getPrisma()): Promise<string> {
  const place = await db.place.findUnique({ where: { id }, select: { placeKind: { select: { name: true } } } });
  return place?.placeKind ? place.placeKind.name.toLowerCase() : "none";
}

const DELEGATE = { works: "work", people: "person", bands: "band", places: "place", sources: "source" } as const;

/** The choices of the places list's kind chip: venues first, then the other kinds, all, none. */
export async function placeTypeOptions(db: PrismaClient = getPrisma()): Promise<Array<{ value: string; label: string }>> {
  const kinds = await db.placeKind.findMany({ orderBy: { position: "asc" }, select: { name: true } });
  const names = kinds.map((k) => k.name.toLowerCase());
  const ordered = names.includes(DEFAULT_PLACE_TYPE) ? [DEFAULT_PLACE_TYPE, ...names.filter((n) => n !== DEFAULT_PLACE_TYPE)] : names;
  return [...ordered, "all", "none"].map((value) => ({ value, label: placeKindLabel(value) }));
}

/** The choices of the sources list's kind chip (HSA-532): every kind (the default), each kind, none. */
export async function sourceTypeOptions(db: PrismaClient = getPrisma()): Promise<Array<{ value: string; label: string }>> {
  const kinds = await db.sourceKind.findMany({ orderBy: { position: "asc" }, select: { name: true } });
  return [{ value: "", label: "Any kind" }, ...kinds.map((k) => ({ value: k.name.toLowerCase(), label: k.name })), { value: "none", label: "No kind set" }];
}

/** True when a record of this kind and ID exists: one small query, for the proxy's 404. */
export async function entityExists(kind: EntityKind, id: number, db: PrismaClient = getPrisma()): Promise<boolean> {
  const delegate = db[DELEGATE[kind]] as unknown as { count(args: object): Promise<number> };
  return (await delegate.count({ where: { id } })) > 0;
}
