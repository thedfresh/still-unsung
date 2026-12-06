import { isoDateText } from "@/lib/data/wording";
import type { PublicShowCard } from "./show-list-types";

/**
 * The "For example:" searches under the homepage's search box, from shows the page already
 * reads: the date, the first song, the place and the band of the first show that has each, in
 * that order. Pass the shows in the order to prefer. Nothing is invented: with no shows it
 * returns nothing, and a repeated text shows once.
 */
export function homeSearchExamples(cards: readonly PublicShowCard[]): string[] {
  const first = (pick: (card: PublicShowCard) => string | null | undefined) => {
    for (const card of cards) {
      const text = pick(card)?.trim();
      if (text) return text;
    }
    return null;
  };
  const found = [
    first((card) => isoDateText(card.date)),
    first((card) => card.setlist.sets.flatMap((set) => set.songs).at(0)?.title),
    first((card) => card.placeName),
    first((card) => card.band?.name),
  ];
  return [...new Set(found.filter((text): text is string => text !== null))];
}
