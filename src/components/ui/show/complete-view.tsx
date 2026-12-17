import type { ReactNode } from "react";
import type { PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import type { SameEvent } from "@/lib/data/shows/same-event";
import { SHOW_SECTION_TITLES } from "@/lib/data/wording";
import { buildPerformanceNotes } from "@/lib/shows/performance-notes";
import { hasSetlist, type ShowSetlist } from "@/lib/shows/setlist";
import { whoPlayed } from "@/lib/shows/who-played";
import type { ShowStatLines } from "@/lib/shows/show-stats";
import { sourceCredits, sourcesLine } from "@/lib/shows/sources-line";
import { SectionHeading } from "@/components/ui/section-heading";
import { AboutShow, MoreShows, NoSetlist } from "./complete-sections";
import { PerformanceNotesSection } from "./performance-notes";
import { SetlistView } from "./setlist-view";
import { SourcesLine, WrittenAbout } from "./show-foot";
import { SourcesViewLink } from "./sources-view-link";
import { Lineup, Recordings, ShowPart, StageTalk } from "./show-sections";
import { StatsSection } from "./show-view-sections";

/**
 * The Sources and credits section: each public source by name and each public contributor's
 * credit, the kinds of evidence, and a link to the Sources view. Nothing when the show has no
 * public citation (HSA-567: no empty sections).
 */
export function SourcesSection({ citations, slug }: { citations: PublicShow["citations"]; slug: string }) {
  const credits = sourceCredits(citations);
  const kinds = sourcesLine(citations);
  if (credits.length === 0 && kinds.length === 0) return null;
  return (
    <ShowPart id="sources-and-credits" title={SHOW_SECTION_TITLES.sources} card={false}>
      {credits.length > 0 && (
        <ul role="list" className="mb-2 flex flex-col gap-1 text-ink">
          {credits.map((credit) => (
            <li key={credit}>{credit}</li>
          ))}
        </ul>
      )}
      <SourcesLine labels={kinds} />
      <SourcesViewLink slug={slug} kind="card" />
    </ShowPart>
  );
}

/**
 * One section's slot. On a phone the slots share one column, in the reading order that `order`
 * gives; from 1024 px each column lists its slots in source order. An empty slot (its section had
 * nothing to show) takes no room.
 */
function Slot({ order, children }: { order: string; children: ReactNode }) {
  return <div className={`min-w-0 empty:hidden ${order} lg:order-none`}>{children}</div>;
}

/**
 * The Complete view's frame (HSA-567, direction C). On a desktop, two columns under the header:
 * left, the setlist, song notes, stage talk and the journal ("Written about"); right, about this
 * show, recordings, on stage ("Who played"), firsts and lasts ("Statistics"), more shows, and the
 * sources. On a phone, one column: setlist, song notes, firsts and lasts, recordings, stage talk,
 * about this show, on stage, journal, more shows, sources. The page's sections go into their slots
 * as they are; the next parts of the build rebuild them. A section shows only when it has content.
 */
export function CompleteView({
  show,
  setlist,
  stats,
  prev,
  next,
  event,
}: {
  show: PublicShow;
  setlist: ShowSetlist;
  stats: ShowStatLines;
  prev: PublicShowLink | null;
  next: PublicShowLink | null;
  event: SameEvent | null;
}) {
  const column = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-10";
  return (
    <div data-complete-view className="flex flex-col gap-10 pb-10 lg:grid lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:items-start lg:gap-x-14">
      <div data-show-column="main" className={column}>
        <Slot order="order-1">
          <section aria-labelledby="setlist" className="flex flex-col">
            <SectionHeading id="setlist" look="band">
              {SHOW_SECTION_TITLES.setlist}
            </SectionHeading>
            {hasSetlist(show.sets) ? <SetlistView setlist={setlist} /> : <NoSetlist show={show} prev={prev} next={next} />}
          </section>
        </Slot>
        <Slot order="order-2">
          <PerformanceNotesSection notes={buildPerformanceNotes(show.sets, show.lineup)} />
        </Slot>
        <Slot order="order-5">
          <StageTalk entries={setlist.talk} />
        </Slot>
        <Slot order="order-8">
          <WrittenAbout writtenAbout={show.writtenAbout} mentionedIn={show.mentionedIn} />
        </Slot>
      </div>
      <div data-show-column="side" className={column}>
        <Slot order="order-6">
          <AboutShow show={show} sets={setlist.sets} />
        </Slot>
        <Slot order="order-4">
          <Recordings recordings={show.recordings} />
        </Slot>
        <Slot order="order-7">
          <Lineup lineup={whoPlayed(show.lineup, show.sets)} />
        </Slot>
        <Slot order="order-3">
          <StatsSection stats={stats} />
        </Slot>
        <Slot order="order-9">
          <MoreShows event={event} year={show.date.dateYear} />
        </Slot>
        <Slot order="order-10">
          <SourcesSection citations={show.citations} slug={show.slug} />
        </Slot>
      </div>
    </div>
  );
}
