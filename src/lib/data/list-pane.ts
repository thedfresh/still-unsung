import { bandThemeClass } from "@/lib/band-theme";
import { listEntities, placeTypeOptions, sourceTypeOptions } from "@/lib/data/entity-lists";
import { deletedRecordLine } from "@/lib/data/records/delete-record";
import { NOT_PUBLIC_TAG } from "@/lib/data/wording";
import { DEFAULT_PLACE_TYPE, type EntityKind, type EntitySort, type ListFilter, type ListPaneData } from "@/lib/entity-lists";
import { typeOfAdminPath } from "@/lib/record-links";

export interface ListPaneQuery {
  kind: EntityKind;
  q: string;
  sort: EntitySort;
  page: number;
  type: string;
  /** "1": only the records the public may not see (HSA-502). */
  notPublic?: "1";
  /** The change of a record just deleted, for the "Deleted … Undo" line; null for none. */
  deleted: number | null;
  /** The list's chips (HSA-531, HSA-532); the list as it opens when absent. */
  filter?: ListFilter;
}

/** The kind chip's choices and the choice the address leaves out: places and sources have one. */
async function kindChoices(kind: EntityKind): Promise<{ options: Array<{ value: string; label: string }>; fallback: string } | null> {
  if (kind === "sources") return { options: await sourceTypeOptions(), fallback: "" };
  if (kind !== "places") return null;
  const options = await placeTypeOptions();
  // Venues by default; if the kind list has no "venue" (an unseeded database), all places.
  return { options, fallback: options.some((o) => o.value === DEFAULT_PLACE_TYPE) ? DEFAULT_PLACE_TYPE : "all" };
}

/** One page of a catalogue list for the admin list pane (HSA-435), with the kind chip's choices and the deleted line. */
export async function readListPane(query: ListPaneQuery): Promise<ListPaneData> {
  const choices = await kindChoices(query.kind);
  const type = choices ? (choices.options.some((o) => o.value === query.type) ? query.type : choices.fallback) : "";
  const list = await listEntities(query.kind, query.q, query.sort, query.page, type, undefined, query.notPublic === "1", query.filter);
  const recordType = typeOfAdminPath(query.kind);
  const line = query.deleted !== null && recordType ? await deletedRecordLine(recordType, query.deleted) : null;
  return {
    rows: list.rows.map(({ id, name, shows, band, hidden, song, facts }) => ({
      id,
      name,
      shows,
      theme: band ? bandThemeClass(band) : undefined,
      tags: hidden ? [NOT_PUBLIC_TAG] : [],
      ...(song ? { song } : {}),
      ...(facts ? { facts } : {}),
    })),
    total: list.total,
    page: list.page,
    pageCount: list.pageCount,
    types: choices ? { options: choices.options, value: type, defaultValue: choices.fallback } : null,
    deleted: line ? { ...line, name: `the ${line.name}` } : null,
  };
}
