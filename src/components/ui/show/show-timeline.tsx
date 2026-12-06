import type { PublicShowCard } from "@/lib/data/public/show-list-types";
import { TITLE_LINK } from "@/components/ui/styles";
import { cardGroups } from "./card-groups";
import { CardSections } from "./card-sections";
import { TimelineCard } from "./timeline-card";

/**
 * A period's shows as a timeline (HSA-385): a heading for each month, then the month's cards in
 * show order. On wide screens the heading sits in a left column and stays in view while its cards
 * scroll. The year-only shows come first, under "Month not known"; a month-only show comes first
 * in its month (the show order). A month heading links to that month's list.
 */
export function ShowTimeline({ cards }: { cards: PublicShowCard[] }) {
  return (
    <div className="flex flex-col gap-8">
      <CardSections
        groups={cardGroups(cards, "month", "Month not known")}
        sectionClass="grid gap-3 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-6"
        headingClass="font-display text-section font-semibold text-ink lg:sticky lg:top-4 lg:self-start"
        linkClass={TITLE_LINK}
        linkNote="open the page of this month"
        listClass="flex min-w-0 flex-col gap-3"
        card={(card) => <TimelineCard key={card.id} card={card} />}
      />
    </div>
  );
}
