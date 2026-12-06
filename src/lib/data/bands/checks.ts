import { compareShows, type ShowOrderKey } from "@/lib/data/order/show-order";
import { dateWords } from "@/lib/data/wording/dates";
import { isUndated, showsOutsideMembers, type BandContext, type MemberFact } from "@/lib/membership/band-checks";
import { buildStrip } from "@/lib/bands/timeline";
import type { BandEditData } from "@/lib/bands/edit-types";
import { adminHref } from "@/lib/record-links";

/**
 * What the band editor says about the saved members, made once (HSA-247): the strip of who was in
 * the band over time, the shows no member's dates reach, the members with no dates, and the
 * count of shows for each year. The rules are the membership module's (`band-checks.ts`) and the
 * strip's (`timeline.ts`); this file only reads them on the band's shows, in the one show order.
 * Pure: the data module reads the rows and passes them in.
 */

/** How many shows outside the members' dates are listed by name; the count is always the whole. */
export const OUTSIDE_LISTED = 10;

type Checks = Pick<BandEditData, "strip" | "outside" | "undated" | "showsByYear">;

export function bandChecks(shows: readonly ShowOrderKey[], members: ReadonlyArray<MemberFact & { label: string }>, band: BandContext): Checks {
  const ordered = [...shows].sort(compareShows);
  const outside = showsOutsideMembers(ordered, members, band);
  const years = new Map<number | null, number>();
  for (const show of ordered) years.set(show.dateYear, (years.get(show.dateYear) ?? 0) + 1);
  const dated = ordered.filter((show) => show.dateYear !== null).at(-1);
  return {
    strip: buildStrip(members, dated?.dateYear == null ? null : { year: dated.dateYear, month: dated.dateMonth }),
    outside: {
      count: outside.length,
      shows: outside.slice(0, OUTSIDE_LISTED).map((show) => ({
        id: show.id,
        label: dateWords(show.dateYear, show.dateMonth, show.dateDay) ?? "Date not known",
        href: adminHref("Show", show.id) ?? "/admin/shows",
      })),
    },
    undated: members.filter(isUndated).map((member) => member.label),
    showsByYear: [...years].map(([year, count]) => ({ year, count })),
  };
}
