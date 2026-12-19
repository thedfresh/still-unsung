import type { PublicShowCard } from "@/lib/data/public/card-types";
import { TITLE_LINK } from "@/components/ui/styles";
import { cardGroups } from "./card-groups";
import { CardSections } from "./card-sections";
import { TimelineCard } from "./timeline-card";

/**
 * Shows as a timeline (HSA-385): a heading for each month (a period's list) or each year (a band
 * page), then its cards in show order. On wide screens the heading sits in a left column and
 * stays in view while its cards scroll. By month, the year-only shows come first, under "Month not
 * known"; a month-only show comes first in its month (the show order). A heading links to the
 * list of that month or year.
 */
export function ShowTimeline({ cards, by = "month", band = [], shown }: { cards: readonly PublicShowCard[]; by?: "month" | "year"; band?: readonly string[]; shown?: ReadonlySet<number> }) {
  // With `shown` (the shows list, HSA-591), the cards it leaves out are drawn hidden, so the browser filters can show them.
  const isHidden = (card: PublicShowCard) => shown !== undefined && !shown.has(card.id);
  const byMonth = by === "month";
  return (
    <div className={`flex flex-col ${byMonth ? "gap-8" : "gap-6"}`}>
      <CardSections
        groups={byMonth ? cardGroups(cards, "month", "Month not known") : cardGroups(cards, "year", undefined, band)}
        sectionClass={`grid gap-3 lg:gap-6 ${byMonth ? "lg:grid-cols-[12rem_minmax(0,1fr)]" : "lg:grid-cols-[8rem_minmax(0,1fr)]"}`}
        headingClass="font-display text-section font-semibold text-ink lg:sticky lg:top-4 lg:self-start"
        linkClass={TITLE_LINK}
        linkNote={`open the page of this ${by}`}
        listClass="flex min-w-0 flex-col gap-3"
        card={(card) => <TimelineCard key={card.id} card={card} hidden={isHidden(card)} />}
        hiddenGroup={shown ? (group) => group.cards.every(isHidden) : undefined}
      />
    </div>
  );
}
