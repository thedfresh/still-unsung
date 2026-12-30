import { TITLE_LINK } from "@/components/ui/styles";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { rolledIds, rollUp } from "@/lib/shows/roll-up";
import type { CardSection } from "@/lib/shows/show-filters";
import { CardSections } from "./card-sections";
import { CardListKey } from "./setlist-key";
import { showLine } from "./show-line";
import { timelineGroups } from "./show-timeline";

/**
 * The sections of the show list for its filter (HSA-608, HSA-671): each year, its shows, and the
 * rows that hold several shows. The filter hides shows, rows and years by them (`hiddenCardsStyle`).
 */
export function lineSections(cards: readonly PublicTimelineCard[]): CardSection[] {
  return timelineGroups(cards, "year").map((group) => ({ key: group.key, ids: group.cards.map((card) => card.id), rolls: rolledIds(rollUp(group.cards)) }));
}

/**
 * The show list on Shows and the date addresses (HSA-671): one key above the list, then a heading
 * for each year, a link to its own address, and its shows as rows (`showLine`). Shows roll up
 * within a year only, so a row never crosses a heading.
 */
export function ShowLineList({ cards }: { cards: readonly PublicTimelineCard[] }) {
  return (
    <div data-card-list className="flex flex-col gap-8">
      <CardListKey cards={cards} />
      <CardSections
        groups={timelineGroups(cards, "year")}
        headingClass="line-year"
        linkClass={TITLE_LINK}
        linkNote="open the page of this year"
        listClass="mt-2 flex min-w-0 flex-col"
        rows={(group) => rollUp(group.cards).map(showLine)}
      />
    </div>
  );
}
