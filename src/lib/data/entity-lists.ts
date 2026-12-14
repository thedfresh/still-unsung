import type { GroupedBand } from "@/lib/band-group";
import { personShowCounts, playWhere, showsByBand, songKindWhere, workPageSummaries } from "@/lib/data/counting";
import { placeCounts } from "@/lib/data/places/tree";
import { lyricsNotGroomedWhere, workWordsNotDoneWhere, workWordsProgress } from "@/lib/data/progress";
import { groupWhere } from "@/lib/data/shows/list";
import { workCitationCounts } from "@/lib/data/works/cited";
import { cutPage } from "@/lib/lists/pages";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { chainOf } from "@/lib/data/places";
import { idsByName } from "@/lib/data/picker";
import { holdsName } from "@/lib/data/search/fold";
import { allOf, hiddenWhere } from "@/lib/data/visibility";
import { DEFAULT_PLACE_TYPE, ENTITIES_PER_PAGE, type EntityKind, type EntitySort, type SongFacts, type WorkFilter } from "@/lib/entity-lists";
import { compareNamedRecords } from "@/lib/order/names";

export interface EntityRow {
  id: number;
  name: string;
  /** One short line under the name, or null. */
  detail: string | null;
  updatedAt: Date;
  /** Every show of the record, public or not (the counting module's `every` rule); null when the kind has no count. */
  shows: number | null;
  /** A band row's colour: the fields that choose its group. Other kinds have none. */
  band?: GroupedBand;
  /** A work row: its first and last play (show IDs; null when never played) and the lyrics mark. */
  work?: { firstShow: number | null; lastShow: number | null; lyricsGroomed: boolean };
}

export interface EntityList {
  /** Each row says whether the public may not see the record (`hidden`). A work row has its song columns (`song`). */
  rows: Array<EntityRow & { hidden: boolean; song?: SongFacts }>;
  total: number;
  page: number;
  pageCount: number;
}

/**
 * `counted`: read the show counts. A page of the index and the "Most shows" sort need them; a
 * record's previous and next do not. `works`: the song list's chips; other kinds ignore them.
 */
type Loader = (db: PrismaClient, q: string, type: string, counted: boolean, works: WorkFilter) => Promise<EntityRow[]>;

/** The song list as it opens: the Hunter songs, no chip on. */
export const NO_WORK_FILTER: WorkFilter = { allKinds: false, wordsNotDone: false, notGroomed: false };

/** The `where` of the song list's chips (HSA-531), each from its rule's module, joined in one query. */
async function workFilterWhere(filter: WorkFilter, db: PrismaClient): Promise<Prisma.WorkWhereInput[]> {
  const and: Prisma.WorkWhereInput[] = [];
  if (!filter.allKinds) and.push(songKindWhere());
  // A play of the work (`playWhere`, at any show, as the work left counts) at a show of the band group.
  if (filter.group !== undefined) and.push({ segments: { some: allOf(playWhere(), { set: { show: await groupWhere(filter.group, db) } }) } });
  if (filter.wordsNotDone) and.push(workWordsNotDoneWhere());
  if (filter.notGroomed) and.push(lyricsNotGroomedWhere());
  return and;
}

/** The most records a catalogue list's search reads: far above the size of any one kind. */
const LIST_MATCH_LIMIT = 5000;

const match = (q: string) => ({ contains: q, mode: "insensitive" }) as const;

/** The line under a row's name: its known parts, joined. */
const detailOf = (parts: Array<string | null>, separator: string): string => parts.filter(Boolean).join(separator);

const LOADERS: Record<EntityKind, Loader> = {
  works: async (db, q, _type, counted, works) => {
    const [names, chips] = await Promise.all([q ? idsByName(db, "work", q, LIST_MATCH_LIMIT) : null, workFilterWhere(works, db)]);
    const [rows, plays] = await Promise.all([
      db.work.findMany({
        // Other names (shown or not) and match spellings find a work. The row shows the title only.
        where: allOf(names ? { id: { in: names } } : {}, ...chips),
        select: { id: true, title: true, titleStatus: true, lyricsGroomed: true, workKind: { select: { name: true } }, updatedAt: true },
      }),
      // Shows: the count of the work's own page (HSA-531), so a song reads the same number here and there.
      counted ? workPageSummaries(db) : null,
    ]);
    return rows.map((row) => {
      const play = plays?.get(row.id);
      return {
        id: row.id,
        name: row.title,
        detail: detailOf([row.workKind.name, row.titleStatus === "WORKING_TITLE" ? "working title" : null], ", "),
        updatedAt: row.updatedAt,
        shows: plays ? (play?.timesPlayed ?? 0) : null,
        work: { firstShow: play?.first ?? null, lastShow: play?.last ?? null, lyricsGroomed: row.lyricsGroomed },
      };
    });
  },
  people: async (db, q, _type, counted) => {
    const [rows, counts] = await Promise.all([
      db.person.findMany({
        where: q ? { OR: [{ id: { in: await idsByName(db, "person", q, LIST_MATCH_LIMIT) } }, { key: match(q) }] } : {},
        select: { id: true, name: true, key: true, updatedAt: true },
      }),
      counted ? personShowCounts(db, "every") : null,
    ]);
    return rows.map((row) => ({ id: row.id, name: row.name, detail: `Key: ${row.key}`, updatedAt: row.updatedAt, shows: counts ? (counts.get(row.id) ?? 0) : null }));
  },
  bands: async (db, q, _type, counted) => {
    const [rows, counts] = await Promise.all([
      db.band.findMany({
        where: q ? { id: { in: await idsByName(db, "band", q, LIST_MATCH_LIMIT) } } : {},
        select: { id: true, name: true, displayName: true, slug: true, isHunterBand: true, updatedAt: true },
      }),
      counted ? showsByBand(db, "every") : null,
    ]);
    const totals = counts ? new Map(counts.map((count) => [count.bandId, count.total])) : null;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      detail: row.displayName,
      updatedAt: row.updatedAt,
      shows: totals ? (totals.get(row.id) ?? 0) : null,
      band: { slug: row.slug, isHunterBand: row.isHunterBand },
    }));
  },
  sources: async (db, q) => {
    // The title and other names find a source (the one name search), and so does its short key.
    const sources = await db.source.findMany({
      where: q ? { OR: [{ id: { in: await idsByName(db, "source", q, LIST_MATCH_LIMIT) } }, { key: match(q) }] } : {},
      select: { id: true, title: true, key: true, zoteroKey: true, sourceKind: { select: { name: true } }, updatedAt: true },
    });
    const noZotero = (key: string | null) => (key === null ? "no Zotero record" : null);
    // No counting rule counts shows for a source: its row shows no count.
    return sources.map(({ id, title, key, zoteroKey, sourceKind, updatedAt }) => ({
      id,
      name: title,
      detail: detailOf([`Key: ${key}`, sourceKind?.name ?? null, noZotero(zoteroKey)], " · "),
      updatedAt,
      shows: null,
    }));
  },
  places: async (db, q, type, counted) => {
    // All places in one query (a few hundred rows): each row shows its full path (venue, city,
    // region, country), and the search also matches the places it is in ("Olympia" finds the
    // venues in Olympia). Venues by default; `type` picks another kind, "all" or "none".
    const [rows, counts] = await Promise.all([
      db.place.findMany({
        select: {
          id: true,
          parentId: true,
          updatedAt: true,
          placeKind: { select: { name: true } },
          names: { orderBy: { position: "asc" }, select: { name: true } },
        },
      }),
      // The admin counts every show at the place and inside it (the place module's roll-up).
      counted ? placeCounts(db, "every") : null,
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const parents = new Map(rows.map((row) => [row.id, row.parentId]));
    const nameOf = (row: (typeof rows)[number]) => row.names[0]?.name ?? `Place ${row.id}`;
    const ancestors = (row: (typeof rows)[number]): string[] =>
      chainOf(parents, row.id).ids.flatMap((id) => {
        const up = byId.get(id);
        return up ? [nameOf(up)] : [];
      });
    const wanted = type || DEFAULT_PLACE_TYPE;
    return rows
      .filter((row) => (wanted === "all" ? true : wanted === "none" ? !row.placeKind : row.placeKind?.name.toLowerCase() === wanted))
      .map((row) => ({ row, path: ancestors(row) }))
      .filter(({ row, path }) => holdsName([...row.names.map((n) => n.name), ...path], q))
      .map(({ row, path }) => ({
        id: row.id,
        name: nameOf(row),
        detail:
          [
            path.length > 0 ? path.join(", ") : null,
            // The kind only in the "all places" list: elsewhere the filter already says it.
            wanted === "all" ? (row.placeKind?.name ?? "no kind") : null,
            row.names.length > 1 ? `Also: ${row.names.slice(1).map((n) => n.name).join(", ")}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || null,
        updatedAt: row.updatedAt,
        shows: counts ? (counts.get(row.id)?.total ?? 0) : null,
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

/**
 * One page of a catalogue list. One query finds the matches (names only), then the sort and the
 * page cut run in code, because the sort ignores a leading article and no column holds that form.
 */
export async function listEntities(
  kind: EntityKind,
  q: string,
  sort: EntitySort,
  page: number,
  type = "",
  db: PrismaClient = getPrisma(),
  notPublic = false,
  works: WorkFilter = NO_WORK_FILTER,
): Promise<EntityList> {
  const hidden = await hiddenIds(kind, db);
  const all = await indexRows(kind, { q, sort, type, notPublic, works }, hidden, true, db);
  const { pages, rows, ...cut } = cutPage(all, page, ENTITIES_PER_PAGE);
  const songs = kind === "works" ? await songFacts(db, rows) : null;
  return { ...cut, rows: rows.map((row) => ({ ...row, hidden: hidden.has(row.id), song: songs?.get(row.id) })), pageCount: pages };
}

/**
 * The song list's own columns for one page of works (HSA-531): the years of the first and last
 * play, the lyrics mark, the words documented (the progress module) and the citations. Three
 * queries in all, whatever the page holds; none for an empty page.
 */
async function songFacts(db: PrismaClient, rows: readonly EntityRow[]): Promise<Map<number, SongFacts>> {
  if (rows.length === 0) return new Map();
  const ids = rows.map((row) => row.id);
  const showIds = [...new Set(rows.flatMap((row) => [row.work?.firstShow ?? null, row.work?.lastShow ?? null]).filter((id) => id !== null))];
  const [words, citations, shows] = await Promise.all([
    workWordsProgress(db, ids),
    workCitationCounts(db, ids),
    db.show.findMany({ where: { id: { in: showIds } }, select: { id: true, dateYear: true } }),
  ]);
  const yearOf = new Map(shows.map((show) => [show.id, show.dateYear]));
  const year = (id: number | null | undefined) => (id == null ? null : (yearOf.get(id) ?? null));
  return new Map(
    rows.map((row) => [
      row.id,
      {
        first: year(row.work?.firstShow),
        last: year(row.work?.lastShow),
        lyricsGroomed: row.work?.lyricsGroomed ?? false,
        words: words.get(row.id) ?? { done: 0, of: 0 },
        citations: citations.get(row.id) ?? 0,
      },
    ]),
  );
}

/** The filters and sort of a catalogue index, as its address holds them. */
export interface EntityIndexQuery {
  q: string;
  sort: EntitySort;
  type: string;
  notPublic: boolean;
  /** The song list's chips (HSA-531); the song list as it opens when absent. */
  works?: WorkFilter;
}

/** Every row of an index in its order, over all its pages. The Public filter (HSA-502) keeps only the records in `hidden`. */
async function indexRows(kind: EntityKind, query: EntityIndexQuery, hidden: Set<number> | null, counted: boolean, db: PrismaClient): Promise<EntityRow[]> {
  const loaded = await LOADERS[kind](db, query.q, query.type, counted, query.works ?? NO_WORK_FILTER);
  return sortRows(query.notPublic && hidden ? loaded.filter((row) => hidden.has(row.id)) : loaded, query.sort);
}

/**
 * Every record of a catalogue index, in its order, over all its pages (HSA-516): the same rows,
 * filters and sort as the index shows. A record's previous and next links step through these,
 * never a second sort. Only the "Most shows" sort reads the counts.
 */
export async function entityIndexRows(kind: EntityKind, query: EntityIndexQuery, db: PrismaClient = getPrisma()): Promise<Array<{ id: number; name: string }>> {
  const hidden = query.notPublic ? await hiddenIds(kind, db) : null;
  return (await indexRows(kind, query, hidden, query.sort === "shows", db)).map((row) => ({ id: row.id, name: row.name }));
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

/** The choices of the places list's kind filter: venues first, then the other kinds, all, none. */
export async function placeTypeOptions(db: PrismaClient = getPrisma()): Promise<Array<{ value: string; label: string }>> {
  const kinds = await db.placeKind.findMany({ orderBy: { position: "asc" }, select: { name: true } });
  const plural = (name: string) => (name.endsWith("y") ? `${name.slice(0, -1)}ies` : `${name}s`);
  const label = (name: string) => plural(name).replace(/^./, (c) => c.toUpperCase());
  const names = kinds.map((k) => k.name.toLowerCase());
  const ordered = names.includes(DEFAULT_PLACE_TYPE) ? [DEFAULT_PLACE_TYPE, ...names.filter((n) => n !== DEFAULT_PLACE_TYPE)] : names;
  return [...ordered.map((n) => ({ value: n, label: label(n) })), { value: "all", label: "All places" }, { value: "none", label: "No kind set" }];
}

/** True when a record of this kind and ID exists: one small query, for the proxy's 404. */
export async function entityExists(kind: EntityKind, id: number, db: PrismaClient = getPrisma()): Promise<boolean> {
  const delegate = db[DELEGATE[kind]] as unknown as { count(args: object): Promise<number> };
  return (await delegate.count({ where: { id } })) > 0;
}
