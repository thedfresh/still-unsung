import { editedShowBill, type EditedBillAct } from "@/lib/bills/lines";
import { showCardKind, shortDate } from "@/lib/data/wording";
import { parseDateText } from "@/lib/partial-date";
import type { DraftDoc } from "@/lib/shows/draft";
import type { ShowEditData } from "@/lib/shows/edit-types";

/**
 * The show's list card header (HSA-533) from the draft, not the saved show (HSA-541): the band and
 * the bill ("Comfort · opened for Big Band"), and the date with its time label. A date box that does
 * not parse yet keeps the saved date, so the header never reads a half-typed date.
 */
export function draftCardHeader(doc: DraftDoc, show: ShowEditData): { kind: string; name: string } {
  const fields = doc.show.fields;
  const stored = new Map(show.bill.map((entry) => [entry.id, entry]));
  const acts: EditedBillAct[] = doc.bill
    .filter((entry) => !entry.removed)
    .map((entry) => {
      const saved = entry.id === null ? undefined : stored.get(entry.id);
      return {
        role: entry.role,
        certainty: entry.certainty,
        actName: entry.actName,
        actBandId: entry.act ? (entry.act.kind === "band" ? entry.act.id : null) : (saved?.actBandId ?? null),
        actPersonId: entry.act ? (entry.act.kind === "person" ? entry.act.id : null) : (saved?.actPersonId ?? null),
      };
    });
  const kind = showCardKind(doc.show.bandLabel, editedShowBill(acts, { bandId: fields.bandId, hunterId: show.hunter?.id ?? null }));
  const parsed = parseDateText(fields.date);
  const parts = parsed.ok ? { dateYear: parsed.span.start.year, dateMonth: parsed.span.start.month, dateDay: parsed.span.start.day } : { dateYear: show.year, dateMonth: show.month, dateDay: show.day };
  const date = shortDate({ ...parts, dateAsWritten: fields.dateAsWritten.trim() || null });
  const time = fields.timeLabel.trim();
  return { kind, name: time ? `${date} · ${time}` : date };
}
