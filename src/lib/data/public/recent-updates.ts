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
    select: { id: true, kind: true, firstShowId: true, showId: true, line: true, namedIds: true },
  });
  const rows = await rowsPublicNow(db, stored);
  const listedShows = [...new Set(rows.filter((row) => isListedKind(row.kind) && row.showId !== null).map((row) => row.showId as number))];
  const lines = await getShowLines(listedShows.map((showId) => ({ showId })), db);
  const showRows = new Map(lines.map((line) => [line.id, showRowOf(line)]));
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
  return { groups };
}
