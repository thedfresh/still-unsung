import { island } from "@/components/ui/island";
import { lineSections, ShowLineList } from "@/components/ui/show/show-line-list";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { packFlags, type ShowFlags } from "@/lib/shows/show-filters";
import { FilteredLines } from "./filtered-lines";
import type { PickOption } from "./instant-parts";

/** The pill row, an island: the rows stay server HTML after it (HSA-606). */
const PillRow = island("filtered-lines", FilteredLines);

/**
 * A record page's shows with their setlists (HSA-675): the show list's rows (`ShowLineList`), with
 * the pill row over them when `bar` is set (the "Full setlists" tab; drawing `ComfortSetlists`).
 * A page of one band leaves the band out of the rows and the Band pill out of the row (`ofOneBand`).
 * `clearHref` is the page's own address.
 */
export function FullSetlists({
  cards,
  flags,
  span,
  bar,
  ofOneBand,
  clearHref,
  venues,
}: {
  cards: readonly PublicTimelineCard[];
  flags: readonly ShowFlags[];
  span: { first: number; last: number } | null;
  bar: boolean;
  ofOneBand: boolean;
  clearHref: string;
  /** A place's venues, for the Venue button of the pill row (HSA-676). */
  venues?: PickOption[];
}) {
  return (
    <>
      {bar && <PillRow packed={packFlags(flags)} span={span} groups={lineSections(cards)} clearHref={clearHref} bands={!ofOneBand} venues={venues} />}
      <ShowLineList cards={cards} withBand={!ofOneBand} />
    </>
  );
}
