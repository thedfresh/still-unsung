import type { Edit } from "@/lib/changes/draft-change";
import type { NewShowOrders } from "@/lib/data/shows/show-times";
import { parseDateText, spanColumns, type DateBox, type DateSpan } from "@/lib/partial-date";
import { isNewRecord, newRecordEdits, placeNameValue, recordValue } from "@/lib/records/new-records";
import { textOrNull } from "./edit-edits";

/**
 * A new show made from the admin show list (HSA-347): the least a show needs. The date as known
 * (the show editor's one date box), and the place or the band as known (the editor's pickers, a
 * new place or band too). Everything else is the schema's default, as for an agent's `create
 * Show`; the show editor sets the rest. Pure: no database, no React.
 */

/** A record the form picked, or the new one it makes (a negative ID, `NEW_RECORD_ID`). */
export interface PickedRecord {
  id: number;
  label: string;
}

/** What the new-show form sends. */
export interface NewShowFields extends DateBox {
  place: PickedRecord | null;
  band: PickedRecord | null;
}

/** The `ref` of the new show in its save. */
export const NEW_SHOW_REF = "new-show";

/** A form with nothing typed yet. */
export const BLANK_NEW_SHOW: NewShowFields = { date: "", dateAsWritten: "", dateCertainty: "CONFIRMED", place: null, band: null };

/** The date the form gives, or what is wrong with the form, in words for it. */
export function readNewShow(fields: NewShowFields): { ok: true; span: DateSpan } | { ok: false; error: string } {
  const parsed = parseDateText(fields.date);
  if (!parsed.ok) return parsed;
  if (parsed.span.start.year === null) return { ok: false, error: "Give the date as known: at least the year." };
  if (fields.place === null && fields.band === null) return { ok: false, error: "Give the place or the band, as known." };
  return parsed;
}

/**
 * The edits of the new show, for the shared save: a new place or band first (with the `ref` the
 * show points at), then the show, then an order for each show on the date it ties with (rule 5,
 * `ordersForNewShow`). An existing place gives no place name: the save takes its latest (rule 6).
 */
export function newShowEdits(fields: NewShowFields, span: DateSpan, showTypeId: number, orders: NewShowOrders): Edit[] {
  const placeId = fields.place?.id ?? null;
  const bandId = fields.band?.id ?? null;
  const made = [
    ...(isNewRecord(placeId) ? newRecordEdits("place", fields.place?.label ?? "") : []),
    ...(isNewRecord(bandId) ? newRecordEdits("band", fields.band?.label ?? "") : []),
  ];
  const show: Edit = {
    op: "create",
    type: "Show",
    ref: NEW_SHOW_REF,
    fields: {
      ...spanColumns(span),
      dateAsWritten: textOrNull(fields.dateAsWritten),
      dateCertainty: fields.dateCertainty,
      ...(placeId === null ? {} : { placeId: recordValue("place", placeId) }),
      ...(isNewRecord(placeId) ? { placeNameId: placeNameValue(placeId) } : {}),
      ...(bandId === null ? {} : { bandId: recordValue("band", bandId) }),
      showTypeId,
      ...(orders.orderOnDate === null ? {} : { orderOnDate: orders.orderOnDate }),
    },
  };
  const others = orders.others.map((other): Edit => ({ op: "update", type: "Show", id: other.id, rev: other.rev, fields: { orderOnDate: other.orderOnDate } }));
  return [...made, show, ...others];
}
