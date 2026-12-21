import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { TITLE_LINK } from "@/components/ui/styles";
import { cardGroups, type CardGroup } from "./card-groups";
import { CardSections } from "./card-sections";
import { CardListKey } from "./setlist-key";
import { TimelineCard } from "./timeline-card";

/** The timeline's sections: by month (a period's list), the year-only shows first under "Month not known"; or by year (a band page). */
export function timelineGroups(cards: readonly PublicTimelineCard[], by: "month" | "year" = "month", band: readonly string[] = []): CardGroup[] {
  return by === "month" ? cardGroups(cards, "month", "Month not known") : cardGroups(cards, "year", undefined, band);
}

/**
 * Shows as a timeline (HSA-385): a heading for each month (a period's list) or each year (a band
 * page), then its cards in show order. On wide screens the heading sits in a left column and
 * stays in view while its cards scroll. By month, the year-only shows come first, under "Month not
 * known"; a month-only show comes first in its month (the show order). A heading links to the
 * list of that month or year. One key above the cards explains the setlists' styles (HSA-638).
 */
export function ShowTimeline({ cards, by = "month", band = [] }: { cards: readonly PublicTimelineCard[]; by?: "month" | "year"; band?: readonly string[] }) {
  const byMonth = by === "month";
  return (
    <div data-card-list className={`flex flex-col ${byMonth ? "gap-8" : "gap-6"}`}>
      <CardListKey cards={cards} />
      <CardSections
        groups={timelineGroups(cards, by, band)}
        sectionClass={`grid gap-3 lg:gap-6 ${byMonth ? "lg:grid-cols-[12rem_minmax(0,1fr)]" : "lg:grid-cols-[8rem_minmax(0,1fr)]"}`}
        headingClass="font-display text-section font-semibold text-ink lg:sticky lg:top-4 lg:self-start"
        linkClass={TITLE_LINK}
        linkNote={`open the page of this ${by}`}
        listClass="flex min-w-0 flex-col gap-3"
        card={(card) => <TimelineCard key={card.id} card={card} />}
      />
    </div>
  );
}
