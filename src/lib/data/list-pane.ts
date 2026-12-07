import { bandStripeClass } from "@/lib/band-theme";
import { listEntities, placeTypeOptions } from "@/lib/data/entity-lists";
import { deletedRecordLine } from "@/lib/data/records/delete-record";
import { DEFAULT_PLACE_TYPE, type EntityKind, type EntitySort, type ListPaneData } from "@/lib/entity-lists";
import { typeOfAdminPath } from "@/lib/record-links";

export interface ListPaneQuery {
  kind: EntityKind;
  q: string;
  sort: EntitySort;
  page: number;
  type: string;
  /** The change of a record just deleted, for the "Deleted … Undo" line; null for none. */
  deleted: number | null;
}

/** One page of a catalogue list for the admin list pane (HSA-435), with the places' kind filter and the deleted line. */
export async function readListPane(query: ListPaneQuery): Promise<ListPaneData> {
  // Places: venues by default, with a choice of kind (HSA-185). Other lists have no filter.
  const options = query.kind === "places" ? await placeTypeOptions() : null;
  const known = (value: string) => options?.some((o) => o.value === value) ?? false;
  // Venues by default; if the kind list has no "venue" (an unseeded database), all places.
  const fallback = known(DEFAULT_PLACE_TYPE) ? DEFAULT_PLACE_TYPE : "all";
  const type = options ? (known(query.type) ? query.type : fallback) : "";
  const list = await listEntities(query.kind, query.q, query.sort, query.page, type);
  const recordType = typeOfAdminPath(query.kind);
  const line = query.deleted !== null && recordType ? await deletedRecordLine(recordType, query.deleted) : null;
  return {
    rows: list.rows.map(({ id, name, detail, shows, band }) => ({ id, name, detail, shows, stripe: band ? bandStripeClass(band) : undefined })),
    total: list.total,
    page: list.page,
    pageCount: list.pageCount,
    types: options ? { options, value: type, defaultValue: fallback } : null,
    deleted: line ? { ...line, name: `the ${line.name}` } : null,
  };
}
