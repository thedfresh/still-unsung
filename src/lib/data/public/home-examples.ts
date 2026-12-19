import { isoDateText } from "@/lib/data/wording";
import type { PublicTimelineCard } from "./card-types";

/**
 * The "For example:" searches under the homepage's search box, from shows the page already
 * reads: the date, the first song, the place and the band of the first show that has each, in
 * that order. Pass the shows in the order to prefer. Nothing is invented: with no shows it
 * returns nothing, and a repeated text shows once.
 */
export function homeSearchExamples(cards: readonly PublicTimelineCard[]): string[] {
  const first = (pick: (card: PublicTimelineCard) => string | null | undefined) => {
    for (const card of cards) {
      const text = pick(card)?.trim();
      if (text) return text;
    }
    return null;
  };
  const found = [
    first((card) => isoDateText(card.date)),
    // A song with a page: never "Title not public" or a talk.
    first((card) => card.lines.sets.flatMap((set) => set.line.flatMap((entry) => entry.titles)).find((title) => title.href !== null)?.title),
    first((card) => card.placeName),
    first((card) => card.band?.name),
  ];
  return [...new Set(found.filter((text): text is string => text !== null))];
}
