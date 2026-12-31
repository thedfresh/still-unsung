import Link from "next/link";
import { TITLE_LINK } from "@/components/ui/styles";
import { groupThemeClass } from "@/lib/band-theme";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { monthDayWords } from "@/lib/data/wording";
import { rolledIds, rollUp } from "@/lib/shows/roll-up";
import { NO_BROWSER_FILTER, type CardSection } from "@/lib/shows/show-filters";
import { listFilterHref, NO_LINK_FILTERS, type LinkFilters } from "@/lib/shows/link-filters";
import { listThemeGroup } from "@/lib/shows/list-title";
import { yearPeriod } from "@/lib/shows/period";
import { showCountWords } from "@/lib/shows/show-list";
import { cardGroups, type CardGroup } from "./card-groups";
import { CardListKey } from "./setlist-key";
import { showLine } from "./show-line";

/** A year of the list and its months, each month with its rows. */
interface YearOfLines {
  year: CardGroup;
  months: { group: CardGroup; rows: PublicTimelineCard[][] }[];
}

/** The heading of a month: its name only, as the list of one year reads it ("February"); "Month not known" first. */
export function monthTitle(group: CardGroup): string {
  const { dateYear, dateMonth } = group.cards[0].date;
  if (dateYear === null) return "Date not known";
  return dateMonth === null ? "Month not known" : (monthDayWords(dateMonth, null) ?? String(dateMonth));
}

/** The list's years, each cut into its months (the year-only shows first), each month into its rows (`rollUp`). */
function yearsOfLines(cards: readonly PublicTimelineCard[]): YearOfLines[] {
  return cardGroups(cards, "year").map((year) => ({
    year,
    months: cardGroups(year.cards, "month").map((group) => ({ group: { ...group, title: monthTitle(group) }, rows: rollUp(group.cards) })),
  }));
}

/**
 * The sections of the show list for its filter (HSA-608, HSA-671): each year, its months, each
 * month's shows and the rows that hold several. The filter hides shows, rows, months and years by
 * them, and counts what is left under each heading (`hiddenCardsStyle`).
 */
export function lineSections(cards: readonly PublicTimelineCard[]): CardSection[] {
  return yearsOfLines(cards).map(({ year, months }) => ({
    key: year.key,
    ids: [],
    months: months.map(({ group, rows }) => ({ key: group.key, ids: group.cards.map((card) => card.id), rolls: rolledIds(rows) })),
  }));
}

/**
 * A heading of the list (drawings `Year1976`, `Shows`): the title, the count of its shows in grey,
 * then a rule to the right edge. A filter's style swaps the count for the count left
 * (`data-count-of`). A year's link keeps the names of the address (`links`: a song, a place, a band
 * or player).
 */
function groupHeading(group: CardGroup, level: "year" | "month", links = NO_LINK_FILTERS) {
  const count = group.cards.length;
  const { dateYear } = group.cards[0].date;
  return (
    <div className={level === "year" ? "line-group" : "line-group line-month"} {...{ [level === "year" ? "data-year-heading" : "data-month-heading"]: "" }}>
      <h2 id={`shows-${group.key}`}>
        {level === "year" && dateYear !== null ? (
          <Link href={listFilterHref({ ...NO_BROWSER_FILTER, dates: yearPeriod(dateYear) }, links)} prefetch={false} className={TITLE_LINK}>
            {group.title}
            <span className="sr-only">, open the page of this year</span>
          </Link>
        ) : (
          group.title
        )}
      </h2>
      <span data-count-of={group.key}>
        <span>{showCountWords(count)}</span>
      </span>
    </div>
  );
}

/**
 * The show list on Shows and the date addresses (HSA-671): one key above the list, then each year
 * and its months, each with its heading and count, and each month's shows as rows (`showLine`).
 * The list draws both headings; the page shows the years' and hides the months', and a filter
 * inside one year shows the months' instead (`listHeadings`). Shows roll up within a month only,
 * so a row never crosses a heading. `links` is the filters the server applied: the year links keep
 * them, and the key takes the colour of a picked band. A band's own page leaves the band out of each row (`withBand`).
 */
export function ShowLineList({ cards, withBand = true, links = NO_LINK_FILTERS }: { cards: readonly PublicTimelineCard[]; withBand?: boolean; links?: LinkFilters }) {
  const theme = links.picks.some((pick) => pick.group) ? groupThemeClass(listThemeGroup(NO_BROWSER_FILTER, links)) : undefined;
  return (
    <div data-card-list className="flex flex-col">
      <CardListKey cards={cards} className={theme} />
      {yearsOfLines(cards).map(({ year, months }) => (
        <section key={year.key} data-card-group={year.key} aria-labelledby={`shows-${year.key}`}>
          {groupHeading(year, "year", links)}
          {/* A month is a plain block, not a named section: hundreds of months would each be a landmark. */}
          {months.map(({ group, rows }) => (
            <div key={group.key} data-card-group={group.key}>
              {groupHeading(group, "month")}
              <ol role="list" className="line-rows">
                {rows.map((row) => showLine(row, withBand))}
              </ol>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
