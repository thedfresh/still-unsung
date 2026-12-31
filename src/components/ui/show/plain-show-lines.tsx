import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { showCountWords } from "@/lib/shows/show-list";
import { rollUp } from "@/lib/shows/roll-up";
import { cardGroups } from "./card-groups";
import { CountHeading } from "./count-heading";
import { showLine } from "./show-line";
import { monthTitle } from "./show-line-list";

/**
 * Some shows as the show list's rows, with no filter row and no year headings (HSA-678): the shows
 * of an event or of a typed date in the search results. `months` gives each month its heading, as
 * the list of one year has them. A month counts only the shows that `counted` holds; the others
 * are listed with their notice.
 */
export function PlainShowLines({ cards, months }: { cards: readonly PublicTimelineCard[]; months?: { counted: ReadonlySet<number> } }) {
  const groups = cardGroups(cards, "month");
  const rows = (some: readonly PublicTimelineCard[]) => rollUp(some).map((row) => showLine(row, true, false));
  if (!months) return <ol role="list" className="line-rows">{groups.flatMap((group) => rows(group.cards))}</ol>;
  return groups.map((group) => {
    const count = group.cards.filter((card) => months.counted.has(card.id)).length;
    return (
      <div key={group.key}>
        <CountHeading level={3} count={count > 0 ? showCountWords(count) : null}>
          {monthTitle(group)}
        </CountHeading>
        <ol role="list" className="line-rows">
          {rows(group.cards)}
        </ol>
      </div>
    );
  });
}
