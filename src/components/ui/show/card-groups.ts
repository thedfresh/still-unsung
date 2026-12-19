import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { monthPeriod, periodPath, yearPeriod } from "@/lib/shows/period";
import { dateWords } from "@/lib/data/wording";

/** A run of cards under one heading: a year, or a month. */
export interface CardGroup {
  key: string;
  title: string;
  /** The page of that period; null when it has none. */
  href: string | null;
  cards: PublicTimelineCard[];
}

/**
 * The cards, already in show order, cut into runs by year or by month. The order is the list's
 * own: a year-only show comes first in its year, a month-only show first in its month. With
 * `groupBy` "month", the year-only shows of a year form a group of their own, `yearOnlyTitle`.
 * The `band` groups chosen go into each heading's link as `?band=`, so the page of the period keeps the view (HSA-424).
 */
export function cardGroups(cards: readonly PublicTimelineCard[], groupBy: "year" | "month", yearOnlyTitle?: string, band: readonly string[] = []): CardGroup[] {
  const search = band.map((group) => `band=${encodeURIComponent(group)}`).join("&");
  const groups: CardGroup[] = [];
  for (const card of cards) {
    const { dateYear: year, dateMonth: month } = card.date;
    const key = groupBy === "year" ? String(year) : `${year}-${month}`;
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      const title = groupBy === "year" ? (year === null ? "Year not known" : String(year)) : (dateWords(year, month, null) ?? "Date not known");
      const yearOnly = groupBy === "month" && month === null && year !== null;
      const path = year === null ? null : periodPath(groupBy === "month" && month !== null ? monthPeriod(year, month) : yearPeriod(year));
      const href = path !== null && search ? `${path}?${search}` : path;
      group = { key, title: yearOnly ? (yearOnlyTitle ?? `${year}, month not known`) : title, href: yearOnly && yearOnlyTitle ? null : href, cards: [] };
      groups.push(group);
    }
    group.cards.push(card);
  }
  return groups;
}
