import type { PrismaClient } from "@/generated/prisma/client";
import type { UpdateKind as StoredKind } from "@/generated/prisma/enums";
import { rowsPublicNow } from "@/lib/data/updates/public-now";
import { getPrisma } from "@/lib/db";
import { isListedKind, kindsOf, rangeStart, type UpdateKind, type UpdatesView } from "@/lib/updates/updates-view";
import { getShowLines } from "./cards";
import { showRowOf } from "./show-list";
import type { ShowRow } from "./show-list-types";

// The page's list of types and the schema's enum are the same set: the build fails when they differ.
type SameSet<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const KINDS_MATCH: SameSet<StoredKind, UpdateKind> = true;
void KINDS_MATCH;

/** One show of a listed type: its slim row, and the lines of its changes, newest first, each once. */
export interface UpdatedShow {
  row: ShowRow;
  lines: string[];
}

/** One type of change on the page: its shows (a listed type), or its count (a counted type). */
export interface UpdateGroup {
  kind: UpdateKind;
  listed: boolean;
  /** A listed type: the number of shows. A counted type: the number of changes, one per show or record. */
  count: number;
  /** The shows of a listed type, by their newest change first; empty for a counted type. */
  shows: UpdatedShow[];
}

/** The Recent updates page (HSA-655): the types with a change in the view's range, in the page's order. */
export interface RecentUpdatesPage {
  groups: UpdateGroup[];
}

/**
 * The Recent updates page's list: the stored rows of the view's types and range (HSA-652), newest
 * first, with the rows a public reader may not see left out (`rowsPublicNow`). It reads stored
 * values in one case only: a named record that no longer exists is judged by the public mark in its
 * last delete item. A listed type gives each show once, with its slim row and the lines of its
 * changes; a counted type gives its number of rows. A fixed number of queries.
 */
export async function readRecentUpdates(view: UpdatesView, db: PrismaClient = getPrisma(), now: Date = new Date()): Promise<RecentUpdatesPage> {
  const kinds = kindsOf(view);
  const stored = await db.recentUpdate.findMany({
    where: { changedAt: { gte: rangeStart(view, now), lte: now }, kind: { in: [...kinds] } },
    orderBy: [{ changedAt: "desc" }, { id: "desc" }],
    select: STORED_UPDATE_SELECT,
  });
  return { groups: groupUpdates(await publicUpdatesOf(stored, db), kinds) };
}

/** One row of "Recently updated" on the home page (HSA-667): a show's slim row, and the types of its changes, newest first, each once. */
export interface RecentlyUpdatedShow {
  row: ShowRow;
  kinds: UpdateKind[];
}

/** How many newest stored rows "Recently updated" looks at before it drops the rows a reader may not see. */
const RECENTLY_SCAN = 200;

/**
 * "Recently updated" on the home page (HSA-667): the newest `limit` shows with a change a reader
 * may see now, of every type, from the rows that Recent updates reads (`rowsPublicNow`). A show
 * with several changes is one row. A change about no show (a song credit) has no row here. A
 * fixed number of queries: it looks at the newest `RECENTLY_SCAN` rows only.
 */
export async function readRecentlyUpdated(limit: number, db: PrismaClient = getPrisma(), now: Date = new Date()): Promise<RecentlyUpdatedShow[]> {
  const stored = await db.recentUpdate.findMany({
    where: { changedAt: { lte: now }, showId: { not: null } },
    orderBy: [{ changedAt: "desc" }, { id: "desc" }],
    take: RECENTLY_SCAN,
    select: STORED_UPDATE_SELECT,
  });
  const kindsOfShow = new Map<number, UpdateKind[]>();
  for (const row of await rowsPublicNow(db, stored)) {
    const showId = row.showId as number;
    const kinds = kindsOfShow.get(showId) ?? (kindsOfShow.size < limit ? [] : null);
    if (!kinds) continue;
    if (!kinds.includes(row.kind)) kinds.push(row.kind);
    kindsOfShow.set(showId, kinds);
  }
  const lines = await getShowLines([...kindsOfShow.keys()].map((showId) => ({ showId })), db);
  const rows = new Map(lines.map((line) => [line.id, showRowOf(line)]));
  return [...kindsOfShow].flatMap(([showId, kinds]) => {
    const row = rows.get(showId);
    return row ? [{ row, kinds }] : [];
  });
}

/** The stored fields that the page and the feed read of one change. */
export const STORED_UPDATE_SELECT = { id: true, kind: true, firstShowId: true, showId: true, line: true, namedIds: true } as const;

/** One stored change, with the fields in `STORED_UPDATE_SELECT`. */
export interface StoredUpdate {
  id: number;
  kind: StoredKind;
  firstShowId: number | null;
  showId: number | null;
  line: string | null;
  namedIds: number[];
}

/** The stored rows a public reader may see now, with the slim row of each show of a listed type. */
export interface PublicUpdates {
  rows: StoredUpdate[];
  showRows: Map<number, ShowRow>;
}

/**
 * Keep the stored rows (newest first) that a public reader may see (`rowsPublicNow`) and load the
 * shows of the listed types. A fixed number of queries. The page and the feed both use this, so a
 * rule has one copy.
 */
export async function publicUpdatesOf(stored: readonly StoredUpdate[], db: PrismaClient): Promise<PublicUpdates> {
  const rows = await rowsPublicNow(db, stored);
  const listedShows = [...new Set(rows.filter((row) => isListedKind(row.kind) && row.showId !== null).map((row) => row.showId as number))];
  const lines = await getShowLines(listedShows.map((showId) => ({ showId })), db);
  return { rows, showRows: new Map(lines.map((line) => [line.id, showRowOf(line)])) };
}

/** Group public rows by the given types, in their order: a listed type gives each show once, a counted type its number of rows. */
export function groupUpdates({ rows, showRows }: PublicUpdates, kinds: readonly UpdateKind[]): UpdateGroup[] {
  const groups: UpdateGroup[] = [];
  for (const kind of kinds) {
    const ofKind = rows.filter((row) => row.kind === kind);
    if (ofKind.length === 0) continue;
    if (!isListedKind(kind)) {
      groups.push({ kind, listed: false, count: ofKind.length, shows: [] });
      continue;
    }
    const byShow = new Map<number, UpdatedShow>();
    for (const row of ofKind) {
      const showRow = row.showId === null ? undefined : showRows.get(row.showId);
      if (!showRow) continue;
      const entry = byShow.get(showRow.id) ?? { row: showRow, lines: [] };
      if (row.line && !entry.lines.includes(row.line)) entry.lines.push(row.line);
      byShow.set(showRow.id, entry);
    }
    if (byShow.size > 0) groups.push({ kind, listed: true, count: byShow.size, shows: [...byShow.values()] });
  }
  return groups;
}
