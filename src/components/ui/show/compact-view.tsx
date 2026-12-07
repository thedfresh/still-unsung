import Link from "next/link";
import type { PublicShow } from "@/lib/data/public/show-types";
import { NO_SOURCE_LINE, SHOW_SECTION_TITLES, SOURCES_VIEW_LINK } from "@/lib/data/wording";
import { buildPerformanceNotes } from "@/lib/shows/performance-notes";
import type { ShowSetlist } from "@/lib/shows/setlist";
import { whoPlayed } from "@/lib/shows/who-played";
import type { ShowStatLines } from "@/lib/shows/show-stats";
import { sourceCredits, sourcesLine } from "@/lib/shows/sources-line";
import { CuratorOnly } from "@/components/ui/curator-only";
import { LINK } from "@/components/ui/styles";
import { PerformanceNotesSection } from "./performance-notes";
import { SetlistView } from "./setlist-view";
import { CiteBlock, SourcesLine, WrittenAbout, type CiteFacts } from "./show-foot";
import { Lineup, Recordings, ShowPart, StageTalk } from "./show-sections";
import { ShowNotes, StatsCard } from "./show-view-sections";

/**
 * The Sources and credits card: each public source by name and each public contributor's credit,
 * the kinds of evidence, and a link to the Sources view. A show with no public citation says so.
 */
export function SourcesCard({ citations, href }: { citations: PublicShow["citations"]; href: string }) {
  const credits = sourceCredits(citations);
  const kinds = sourcesLine(citations);
  return (
    <ShowPart id="sources-and-credits" title={SHOW_SECTION_TITLES.sources} card>
      {credits.length > 0 && (
        <ul role="list" className="mb-2 flex flex-col gap-1 text-ink">
          {credits.map((credit) => (
            <li key={credit}>{credit}</li>
          ))}
        </ul>
      )}
      {kinds.length > 0 ? <SourcesLine labels={kinds} /> : <p className="text-body">{NO_SOURCE_LINE}</p>}
      <CuratorOnly>
        <p className="mt-2.5">
          <Link href={href} className={`${LINK} text-small font-semibold`}>
            {SOURCES_VIEW_LINK}
          </Link>
        </p>
      </CuratorOnly>
    </ShowPart>
  );
}

/**
 * The Compact view's body (round 3): the setlist as the hero, with the cards in a side column from
 * 1024 px. On a narrow screen one column, in this order: the setlist and Performance notes, the
 * cards (Statistics first), then the show notes and stage talk. The grid places the three blocks;
 * the source order is the narrow order.
 */
export function CompactView({
  show,
  setlist,
  stats,
  sourcesHref,
  cite,
}: {
  show: PublicShow;
  setlist: ShowSetlist;
  stats: ShowStatLines;
  sourcesHref: string;
  cite: CiteFacts;
}) {
  return (
    <div className="grid grid-cols-1 gap-y-10 pb-10 lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:grid-rows-[auto_1fr] lg:gap-x-14">
      <div className="flex min-w-0 flex-col gap-10 lg:[grid-area:1/1]">
        <section aria-labelledby="setlist" className="flex flex-col gap-3">
          <h2 id="setlist" className="text-lead font-semibold text-band-ink">
            Setlist
          </h2>
          <SetlistView setlist={setlist} />
        </section>
        <PerformanceNotesSection notes={buildPerformanceNotes(show.sets, show.lineup)} />
      </div>
      <aside aria-label="About this show" data-show-cards className="flex min-w-0 flex-col gap-4 lg:[grid-area:1/2/3/3]">
        <StatsCard stats={stats} />
        <Recordings recordings={show.recordings} card />
        <Lineup lineup={whoPlayed(show.lineup, show.sets)} card />
        <SourcesCard citations={show.citations} href={sourcesHref} />
        <CiteBlock facts={cite} />
      </aside>
      <div className="flex min-w-0 flex-col gap-10 lg:[grid-area:2/1]">
        <ShowNotes notes={show.notes} sets={setlist.sets} />
        <StageTalk entries={setlist.talk} />
        <WrittenAbout writtenAbout={show.writtenAbout} mentionedIn={show.mentionedIn} />
      </div>
    </div>
  );
}
