"use server";

import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { idSchema } from "@/lib/ids";
import { listEntities, placeTypeOptions } from "@/lib/data/entity-lists";
import { deletedRecordLine } from "@/lib/data/records/delete-record";
import { DEFAULT_PLACE_TYPE, ENTITY_KINDS, SORTS, type EntityKind, type EntitySort } from "@/lib/entity-lists";
import { bandStripeClass } from "@/lib/band-theme";
import { typeOfAdminPath } from "@/lib/record-links";

/** One row of the list pane, as the browser gets it: no dates, only what the row shows. */
export interface ListPaneRow {
  id: number;
  name: string;
  detail: string | null;
  shows: number | null;
  /** A band row's colour classes (`bandStripeClass`): the 4 px bar. Other kinds have none. */
  stripe?: string;
}

export interface ListPaneData {
  rows: ListPaneRow[];
  total: number;
  page: number;
  pageCount: number;
  /** Places only: the kind filter's choices and the choice in force. */
  types: { options: Array<{ value: string; label: string }>; value: string; defaultValue: string } | null;
  /** The line after a delete from an editor, for the top of the pane (HSA-402). */
  deleted: { changesetId: number; name: string; goes: readonly string[]; undone: boolean } | null;
}

const input = z.object({
  kind: z.enum(ENTITY_KINDS),
  q: z.string().trim().max(100),
  sort: z.enum(SORTS),
  page: z.number().int().min(1).max(100_000),
  type: z.string().trim().toLowerCase().max(40),
  deleted: idSchema.nullable(),
});

const read = defineAction({
  input,
  roles: ["ADMIN"],
  run: async (query): Promise<ListPaneData> => {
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
  },
});

/** One page of a catalogue list for the list pane (HSA-435). Read-only; ADMIN only. */
export async function readListPaneAction(query: { kind: EntityKind; q: string; sort: EntitySort; page: number; type: string; deleted: number | null }): Promise<ActionResult<ListPaneData>> {
  return read(query);
}
