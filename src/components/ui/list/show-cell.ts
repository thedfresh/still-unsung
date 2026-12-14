import type { PublicShowLabel } from "@/lib/data/public/work-types";
import { showDateLine } from "@/lib/data/labels";
import { dateWithTime, publicDate } from "@/lib/data/wording";
import type { InstantCellPart } from "@/lib/lists/instant";
import { publicHref } from "@/lib/record-links";

/** A show's date as a link in an instant table; the full date line for a screen reader when the date alone says less. */
export function showCell(show: PublicShowLabel | null): InstantCellPart[] {
  if (!show) return [];
  const text = dateWithTime(publicDate(show.date).text, show.timeText);
  const full = showDateLine(show);
  return [{ text, href: publicHref("Show", show.slug) ?? undefined, sr: full !== text ? ` (${full})` : undefined }];
}
