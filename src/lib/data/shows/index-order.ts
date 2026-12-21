import type { PrismaClient } from "@/generated/prisma/client";
import { chosenPlaceName } from "@/lib/data/labels";
import { orderedShowIds, UNDATED_SHOWS_WHERE } from "@/lib/data/order";
import { showWordsProgress } from "@/lib/data/progress";
import { gridStateOf, shownGridRows } from "@/lib/lists/grid";
import { SHOW_GRID, type ShowGridRow } from "@/lib/shows/index-grid";
import { showListParamsSchema, showsServerFilterOf } from "@/lib/validation/shows";
import { showCitationCounts } from "./cited";
import { indexWhere, partCounts, SEARCH_AND_SORT_SELECT, searchAndSortFacts } from "./list";
import { JOIN } from "./review-queries";

/**
 * The IDs of the shows that the Shows index shows with these address params, in its order: what a
 * show's previous and next links step through. It gives the same shows in the same order as the
 * grid (`SHOW_GRID` over `listShows`; `tests/db/show-index-order.test.ts` checks it), but every
 * open of a show runs it, so it never reads the index's rows. The chips are filters in the
 * database, by the same rules that set the grid's flags. The plain index (sorted by date, no
 * search) reads only the order; a search or another sort reads only what it compares.
 */
export async function shownShowIds(params: URLSearchParams, db: PrismaClient): Promise<number[]> {
  const query = showListParamsSchema.parse(Object.fromEntries(params));
  const state = gridStateOf(params, SHOW_GRID);
  const { year, group, status } = query;
  // The grid keeps no show for a chip value that means nothing ("year=abc").
  if ((["year", "group", "status"] as const).some((chip) => state.chips[chip] !== undefined && query[chip] === undefined)) return [];
  const chips = { year, group, status, notPublic: query.notPublic === "1", wordsNotDone: query.wordsNotDone === "1", noSource: query.noSource === "1" };
  const { where } = await indexWhere("", { ...showsServerFilterOf(query), ...chips }, db);
  const [ordered, undatedRows] = await Promise.all([orderedShowIds(db, where), db.show.findMany({ where: { AND: [where, UNDATED_SHOWS_WHERE] }, select: { id: true }, orderBy: { id: "asc" } })]);
  // The grid puts a show with no year last in both directions, by its ID.
  const undated = undatedRows.map((show) => show.id);
  const without = new Set(undated);
  const dated = ordered.filter((id) => !without.has(id));
  if (state.q.trim() === "" && state.sort === SHOW_GRID.defaultSort) return [...(state.dir === "desc" ? dated.reverse() : dated), ...undated];

  const order = new Map(dated.map((id, index) => [id, index]));
  const by = (key: string) => state.sort === key;
  const [shows, counts, words, citations] = await Promise.all([
    db.show.findMany({ ...JOIN, where: { id: { in: ordered } }, select: { id: true, placeNameId: true, band: { select: { name: true } }, ...SEARCH_AND_SORT_SELECT } }),
    by("segments") ? partCounts(db, ordered) : null,
    by("words") ? showWordsProgress(db, ordered) : null,
    by("sources") ? showCitationCounts(db, ordered) : null,
  ]);
  const rows = shows.map(
    (show): SortRow => ({
      id: show.id,
      band: show.band?.name ?? null,
      placeName: chosenPlaceName(show),
      segmentCount: counts?.get(show.id)?.segments ?? 0,
      words: words?.get(show.id) ?? { done: 0, of: 0 },
      citations: citations?.get(show.id) ?? 0,
      grid: { order: order.get(show.id) ?? null, ...searchAndSortFacts(show) },
    }),
  );
  // The database has applied the chips, so the grid's rule applies only the search and the sort.
  return shownGridRows(rows as ShowGridRow[], { ...state, chips: {} }, SHOW_GRID).map((row) => row.id);
}

/** A grid row without the facts that only the chips read. */
type SortRow = Omit<ShowGridRow, "grid"> & { grid: Pick<ShowGridRow["grid"], "order" | "minutes" | "changed" | "when" | "names"> };
