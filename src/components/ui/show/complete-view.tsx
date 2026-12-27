import type { ReactNode } from "react";
import type { PublicRelease } from "@/lib/data/public/show-releases";
import type { MorePublicShows, PublicShow } from "@/lib/data/public/show-types";
import { SHOW_SECTION_TITLES, showBillWords } from "@/lib/data/wording";
import { buildPerformanceNotes } from "@/lib/shows/performance-notes";
import { hasSetlist, type ShowSetlist } from "@/lib/shows/setlist";
import { showViewHref } from "@/lib/shows/show-views";
import { whoPlayed } from "@/lib/shows/who-played";
import type { ShowStatLines } from "@/lib/shows/show-stats";
import { AboutShow, Journal, MoreShows, NoSetlist, SourcesBox } from "./complete-sections";
import { SetlistView } from "./setlist-view";
import { OnStage, Recordings } from "./show-sections";
import { StageTalk } from "./stage-talk";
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
 * sideways), two columns under the header: left, the setlist with its song notes, Hunter's
 * journal entries, stage talk and on stage; right, about this show, firsts and lasts, recordings, sources and more shows
 * (HSA-576, HSA-577; on stage on the left: user, 2026-12-23). Narrower, one column: setlist and song notes, firsts and lasts, recordings,
 * stage talk, about this show, on stage, journal, sources, more shows. With no setlist, about this show
 * comes right after the "No setlist" line there; on a desktop it is always on the right (user, 2026-12-22).
 * Written about and the per-fact sources are in the Verbose and Sources views (HSA-570). A section shows only when it has content.
 */
export function CompleteView({
  show,
  setlist,
  stats,
  more,
  releases = [],
}: {
  show: PublicShow;
  setlist: ShowSetlist;
  stats: ShowStatLines;
  more: MorePublicShows | null;
  /** The releases that hold songs of the show, for the Recordings card (item 213). */
  releases?: readonly PublicRelease[];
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
        <Slot order="order-8">
          <Journal show={show} />
        </Slot>
        <Slot order="order-5">
          <StageTalk entries={setlist.talk} moreHref={setlist.talkLeftOut ? showViewHref(show.slug, "verbose") : null} />
        </Slot>
        {/* On a desktop the lineup ends the wide column: it is the tall section, and the side column stays short (user, 2026-12-23). */}
        <Slot order="order-7">
          <OnStage bill={showBillWords(show)} lineup={whoPlayed(show.lineup, show.sets)} singers={buildPerformanceNotes(show.sets, show.lineup)} />
        </Slot>
      </div>
      <div data-show-column="side" className={column}>
        {/* On a phone with no setlist, the notes are what is known of the show: they come right after that line. */}
        <Slot order={listed ? "order-6" : "order-2"}>
          <AboutShow show={show} />
        </Slot>
        <Slot order="order-3">
          <FirstsAndLasts stats={stats} />
        </Slot>
        <Slot order="order-4">
          <Recordings recordings={show.recordings} releases={releases} brief />
        </Slot>
        <Slot order="order-9">
          <SourcesBox lines={show.sourcesBox} />
        </Slot>
        <Slot order="order-10">
          <MoreShows show={show} more={more} />
        </Slot>
      </div>
    </div>
  );
}
