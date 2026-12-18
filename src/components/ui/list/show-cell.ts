import type { PublicShowLabel } from "@/lib/data/public/work-types";
import { showDateLine } from "@/lib/data/labels";
import { dateWithTime, listDateText, publicDate, publicDateMark } from "@/lib/data/wording";
import type { InstantCellPart } from "@/lib/lists/instant";
import { publicHref } from "@/lib/record-links";

/** A show's date as a link in an instant table; the full date line for a screen reader when the date alone says less. */
export function showCell(show: PublicShowLabel | null): InstantCellPart[] {
  if (!show) return [];
  const date = publicDateMark(show.date);
  // A grid date is always yyyy-mm-dd (user, 2026-12-17); words only when the year is not known.
  const text = dateWithTime(listDateText(show.date) ?? date.text, show.timeText);
  const full = showDateLine(show);
  // The "?" mark says the doubt, so the screen-reader line is not needed for a date's doubt alone.
  const same = full === text || full === dateWithTime(publicDate(show.date).text, show.timeText);
  return [{ text, href: publicHref("Show", show.slug) ?? undefined, sr: same ? undefined : ` (${full})`, doubt: date.doubt ?? undefined }];
}
