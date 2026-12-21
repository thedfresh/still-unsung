import type { ReactNode } from "react";
import type { MorePublicShows, PublicShow } from "@/lib/data/public/show-types";
import { SHOW_SECTION_TITLES, showBillWords } from "@/lib/data/wording";
import { buildPerformanceNotes } from "@/lib/shows/performance-notes";
import { hasSetlist, type ShowSetlist } from "@/lib/shows/setlist";
import { whoPlayed } from "@/lib/shows/who-played";
import type { ShowStatLines } from "@/lib/shows/show-stats";
import { AboutShow, Journal, MoreShows, NoSetlist, SourcesBox } from "./complete-sections";
import { SetlistView } from "./setlist-view";
import { OnStage, Recordings, StageTalk } from "./show-sections";
import { FirstsAndLasts } from "./show-view-sections";

/**
 * One section's slot. On a phone the slots share one column, in the reading order that `order`
 * gives; from 1024 px each column lists its slots in source order. An empty slot (its section had
 * nothing to show) takes no room.
 */
function Slot({ order, children }: { order: string; children: ReactNode }) {
  return <div className={`min-w-0 empty:hidden ${order} lg:order-none`}>{children}</div>;
}

/**
 * The Complete view (HSA-567 to HSA-568, direction C). From 1024 px wide (a desktop, a tablet held
 * sideways), two columns under the header: left, the setlist with its song notes, stage talk and
 * the journal; right, about this show, firsts and lasts, recordings, on stage and more shows
 * (HSA-576, HSA-577). Narrower, one column: setlist and song notes, firsts and lasts, recordings,
 * stage talk, about this show, on stage, journal, more shows. With no setlist, about this show
 * follows the "No setlist" line in the left column. The Sources box closes the right column, and
 * the page on a phone (HSA-634).
 * Written about and the per-fact sources are in the Verbose and Sources views (HSA-570). A section shows only when it has content.
 */
export function CompleteView({
  show,
  setlist,
  stats,
  more,
}: {
  show: PublicShow;
  setlist: ShowSetlist;
  stats: ShowStatLines;
  more: MorePublicShows | null;
}) {
  const listed = hasSetlist(show.sets);
  const column = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10";
  return (
    <div data-complete-view className="flex flex-col gap-10 pb-10 lg:grid lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:items-start lg:gap-x-14">
      <div data-show-column="main" className={column}>
        <Slot order="order-1">
          <section aria-labelledby="setlist" className="flex flex-col">
            {/* No visible "Setlist" heading (direction C, HSA-570): the set names lead the lines. A screen reader still has one. */}
            <h2 id="setlist" className="sr-only">
              {SHOW_SECTION_TITLES.setlist}
            </h2>
            {listed ? <SetlistView setlist={setlist} /> : <NoSetlist show={show} />}
          </section>
        </Slot>
        {/* With no setlist, what is known of the show is its notes: they take the main column (HSA-577). */}
        {!listed && (
          <Slot order="order-2">
            <AboutShow show={show} />
          </Slot>
        )}
        <Slot order="order-5">
          <StageTalk entries={setlist.talk} />
        </Slot>
        <Slot order="order-8">
          {/* Hunter's journal has no data yet: the section waits for its first entry. */}
          <Journal entries={[]} />
        </Slot>
      </div>
      <div data-show-column="side" className={column}>
        {listed && (
          <Slot order="order-6">
            <AboutShow show={show} />
          </Slot>
        )}
        <Slot order="order-3">
          <FirstsAndLasts stats={stats} />
        </Slot>
        <Slot order="order-4">
          <Recordings recordings={show.recordings} brief />
        </Slot>
        <Slot order="order-7">
          <OnStage bill={showBillWords(show)} lineup={whoPlayed(show.lineup, show.sets)} singers={buildPerformanceNotes(show.sets, show.lineup)} />
        </Slot>
        <Slot order="order-9">
          <MoreShows show={show} more={more} />
        </Slot>
        <Slot order="order-10">
          <SourcesBox lines={show.sourcesBox} />
        </Slot>
      </div>
    </div>
  );
}
