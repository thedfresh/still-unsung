import { recentEvidence, type RecentEvidence } from "@/lib/data/changes/admin-save";
import { placeNameChoices } from "@/lib/data/places/switch-name";
import type { ShowsFilter } from "@/lib/record-links";
import { deletedShowLine } from "./delete-show";
import { listShows, type ShowList } from "./list";

export interface ShowListPaneQuery {
  /** The filters a count of shows links to (`showsServerFilterOf`); the grid filters the rest in the browser. */
  filter: ShowsFilter;
  /** The change of a show just deleted, for the "Deleted … Undo" line; undefined for none. */
  deleted: number | undefined;
}

/** Every show of the Shows index (HSA-439, HSA-548), with what the pane's bars need. */
export interface ShowListPaneData {
  list: ShowList;
  /** Set when the list holds the shows of one place: the switch-names bar (HSA-245). */
  switching: { names: Array<{ id: number; label: string }>; current: number | null; recent: RecentEvidence[] } | null;
  deleted: { changesetId: number; name: string; goes: readonly string[]; undone: boolean } | null;
}

/** Reads every show of the index with its filters, the switch-names bar's choices and the deleted line. */
export async function readShowListPane(query: ShowListPaneQuery, userId: string): Promise<ShowListPaneData> {
  const { filter } = query;
  // A list of the shows attached to one place offers to switch ticked shows to another of its names (HSA-245).
  const switching = filter.place !== undefined && filter.direct === true;
  const [list, names, recent, deleted] = await Promise.all([
    listShows("", undefined, "oldest", filter),
    switching ? placeNameChoices(filter.place as number) : Promise.resolve([]),
    switching ? recentEvidence(userId) : Promise.resolve([]),
    query.deleted !== undefined ? deletedShowLine(query.deleted) : Promise.resolve(null),
  ]);
  return {
    list,
    switching: switching ? { names, current: filter.placeName ?? null, recent } : null,
    deleted,
  };
}
