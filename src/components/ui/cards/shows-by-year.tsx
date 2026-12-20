import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { ShowTimeline } from "@/components/ui/show/show-timeline";

/**
 * A record page's shows as cards by year, such as a band's: the year list's timeline
 * (`ShowTimeline`) with a heading for each year, a link to that year's page. This shared entry
 * lets a record type's folder use the timeline without importing the show folder.
 */
export function ShowsByYear({ cards }: { cards: readonly PublicTimelineCard[] }) {
  return <ShowTimeline cards={cards} by="year" />;
}
