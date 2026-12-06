import type { DateRangeParts } from "@/lib/people/appearances";

/**
 * The strip of who was in the band over time (HSA-247), drawn from the members' dates. A band that
 * lasted 36 months or less gets one column for each month; a longer one gets one for each year.
 * A member with an open end runs to the last known month of the band: its latest show, or the
 * latest date any member has. A member with an end but no start runs from the first column. A member with no date is not drawn: it is a check
 * (`isUndated` of the membership module). Pure: no database, no React.
 */

/** The longest span, in months, that is drawn by month. */
export const MONTH_STRIP_LIMIT = 36;

export interface StripMember extends DateRangeParts {
  label: string;
}

export interface StripRow {
  label: string;
  /** The first and last column the member fills, counted from 0. */
  from: number;
  to: number;
  /** True when the member has no end: the bar runs to the end of the strip. */
  openEnd: boolean;
  /** True when the member has no start: the bar begins at the start of the strip. */
  openStart: boolean;
}

export interface Strip {
  unit: "month" | "year";
  /** The column labels, in order: "May 1978" or "1978". */
  columns: string[];
  rows: StripRow[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A month as one number; a missing month is `fill` (the first or the last month of the year). */
const monthIndex = (year: number, month: number | null, fill: number) => year * 12 + (month ?? fill) - 1;

/** The strip of the members that have dates, or null when no member has a year. `lastShow` is the date of the band's latest show. */
export function buildStrip(members: readonly StripMember[], lastShow: { year: number; month: number | null } | null): Strip | null {
  const spans = members.flatMap((member) => {
    const start = member.dateYear === null ? null : monthIndex(member.dateYear, member.dateMonth, 1);
    const end = member.dateEndYear === null ? null : monthIndex(member.dateEndYear, member.dateEndMonth, 12);
    return start === null && end === null ? [] : [{ label: member.label, start, end }];
  });
  if (spans.length === 0) return null;
  const known = spans.flatMap((s) => [s.start, s.end]).filter((n): n is number => n !== null);
  const last = Math.max(...known, lastShow ? monthIndex(lastShow.year, lastShow.month, 12) : -Infinity);
  const first = Math.min(...known);
  const unit = last - first + 1 <= MONTH_STRIP_LIMIT ? "month" : "year";
  const column = (index: number) => (unit === "month" ? index - first : Math.floor(index / 12) - Math.floor(first / 12));
  const columns =
    unit === "month"
      ? Array.from({ length: last - first + 1 }, (_, i) => `${MONTHS[(first + i) % 12]} ${Math.floor((first + i) / 12)}`)
      : Array.from({ length: Math.floor(last / 12) - Math.floor(first / 12) + 1 }, (_, i) => String(Math.floor(first / 12) + i));
  const rows = spans.map((s): StripRow => ({
    label: s.label,
    from: column(s.start ?? first),
    to: column(s.end ?? last),
    openEnd: s.end === null,
    openStart: s.start === null,
  }));
  return { unit, columns, rows };
}
