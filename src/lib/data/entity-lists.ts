import type { GroupedBand } from "@/lib/band-group";
import { allWorkSummaries, personShowCounts, showsByBand } from "@/lib/data/counting";
import { placeCounts } from "@/lib/data/places/tree";
import { cutPage } from "@/lib/lists/pages";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { chainOf } from "@/lib/data/places";
import { idsByName } from "@/lib/data/picker";
import { holdsName } from "@/lib/data/search/fold";
import { hiddenWhere } from "@/lib/data/visibility";
import { DEFAULT_PLACE_TYPE, ENTITIES_PER_PAGE, type EntityKind, type EntitySort } from "@/lib/entity-lists";
import { compareNamedRecords, nameNeighbourChoices } from "@/lib/order/names";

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
}

export interface EntityList {
  /** Each row says whether the public may not see the record (`hidden`). */
  rows: Array<EntityRow & { hidden: boolean }>;
  total: number;
  page: number;
  pageCount: number;
}

type Loader = (db: PrismaClient, q: string, type: string) => Promise<EntityRow[]>;

/** The most records a catalogue list's search reads: far above the size of any one kind. */
const LIST_MATCH_LIMIT = 5000;

const match = (q: string) => ({ contains: q, mode: "insensitive" }) as const;

/** The line under a row's name: its known parts, joined. */
const detailOf = (parts: Array<string | null>, separator: string): string => parts.filter(Boolean).join(separator);

const LOADERS: Record<EntityKind, Loader> = {
  works: async (db, q) => {
    const [rows, plays] = await Promise.all([
      db.work.findMany({
        // Other names (shown or not) and match spellings find a work. The row shows the title only.
        where: q ? { id: { in: await idsByName(db, "work", q, LIST_MATCH_LIMIT) } } : {},
        select: { id: true, title: true, titleStatus: true, workKind: { select: { name: true } }, updatedAt: true },
      }),
      allWorkSummaries(db, "every"),
    ]);
    return rows.map((row) => ({
      id: row.id,
      name: row.title,
      detail: detailOf([row.workKind.name, row.titleStatus === "WORKING_TITLE" ? "working title" : null], ", "),
      updatedAt: row.updatedAt,
      shows: plays.get(row.id)?.timesPlayed ?? 0,
    }));
  },
  people: async (db, q) => {
    const [rows, counts] = await Promise.all([
      db.person.findMany({
        where: q ? { OR: [{ id: { in: await idsByName(db, "person", q, LIST_MATCH_LIMIT) } }, { key: match(q) }] } : {},
        select: { id: true, name: true, key: true, updatedAt: true },
      }),
      personShowCounts(db, "every"),
    ]);
    return rows.map((row) => ({ id: row.id, name: row.name, detail: `Key: ${row.key}`, updatedAt: row.updatedAt, shows: counts.get(row.id) ?? 0 }));
  },
  bands: async (db, q) => {
    const [rows, counts] = await Promise.all([
      db.band.findMany({
        where: q ? { id: { in: await idsByName(db, "band", q, LIST_MATCH_LIMIT) } } : {},
        select: { id: true, name: true, displayName: true, slug: true, isHunterBand: true, updatedAt: true },
      }),
      showsByBand(db, "every"),
    ]);
    const totals = new Map(counts.map((count) => [count.bandId, count.total]));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      detail: row.displayName,
      updatedAt: row.updatedAt,
      shows: totals.get(row.id) ?? 0,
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
  places: async (db, q, type) => {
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
      placeCounts(db, "every"),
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
        shows: counts.get(row.id)?.total ?? 0,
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
): Promise<EntityList> {
  const [loaded, hidden] = await Promise.all([LOADERS[kind](db, q, type), hiddenIds(kind, db)]);
  // The Public filter (HSA-502): only the records the public may not see, by the visibility rule.
  const kept = notPublic ? loaded.filter((row) => hidden.has(row.id)) : loaded;
  const all = sortRows(kept, sort);
  const { pages, rows, ...cut } = cutPage(all, page, ENTITIES_PER_PAGE);
  return { ...cut, rows: rows.map((row) => ({ ...row, hidden: hidden.has(row.id) })), pageCount: pages };
}

/** The IDs of the records of a kind that the public may not see: one query, by the visibility rule. */
async function hiddenIds(kind: EntityKind, db: PrismaClient): Promise<Set<number>> {
  const delegate = db[DELEGATE[kind]] as unknown as { findMany(args: object): Promise<Array<{ id: number }>> };
  return new Set((await delegate.findMany({ where: hiddenWhere(DELEGATE[kind]), select: { id: true } })).map((row) => row.id));
}

/**
 * The previous and next record of one record in a catalogue list (HSA-449): the same rows, filter
 * and name order as the list shows. A place the default filter hides (a city) takes the list of
 * its own kind, or "No kind set". The editors' previous and next links read this, never a second sort.
 */
export async function listNeighbours(kind: EntityKind, id: number, db: PrismaClient = getPrisma()) {
  let rows = await LOADERS[kind](db, "", "");
  if (kind === "places" && !rows.some((row) => row.id === id)) {
    const place = await db.place.findUnique({ where: { id }, select: { placeKind: { select: { name: true } } } });
    rows = await LOADERS[kind](db, "", place?.placeKind ? place.placeKind.name.toLowerCase() : "none");
  }
  return nameNeighbourChoices(rows, id);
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
