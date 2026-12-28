import type { PublicPerformances } from "@/lib/data/public/work-types";
import { NO_PERFORMANCE_LINE, PERFORMANCES_INTRO, SETLIST_COUNT_NOTE, PERFORMANCES_TITLE, SONG_FACT_LABELS, playSummaryLines, showsText } from "@/lib/data/wording";
import { island } from "@/components/ui/island";
import { ListSection } from "@/components/ui/list/list-section";
import { ShowDateLink, showDateText } from "@/components/ui/list/show-date";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { PerformanceTable } from "./performance-table";

/** The performances table: an island on the plain public server (HSA-609), so it sorts in the page. */
const Table = island("performance-table", PerformanceTable);

/** The id of the performances section: the no-script sort form comes back to it. */
const PERFORMANCES_ANCHOR = "performances-section";

/** A show's date: the quotable `YYYY-MM-DD` form, else the date in words. */
const dateOf = showDateText;

/**
 * The four key facts of the song page, from the counting module: times played, the first and
 * the last play, and the longest gap. A song played once has one "only" tile in place of first and
 * last, and no gap. A longest gap of 0 shows has no tile. A song never played has no tiles.
 */
export function SongTiles({ plays }: { plays: PublicPerformances }) {
  if (plays.total === 0 || !plays.first || !plays.last) return null;
  const tiles: FactTile[] = [{ label: SONG_FACT_LABELS.played, value: showsText(plays.total) }];
  if (plays.total === 1) tiles.push({ label: SONG_FACT_LABELS.only, value: <ShowDateLink show={plays.first} /> });
  else tiles.push({ label: SONG_FACT_LABELS.first, value: <ShowDateLink show={plays.first} /> }, { label: SONG_FACT_LABELS.last, value: <ShowDateLink show={plays.last} /> });
  if (plays.longestGap && plays.longestGap.gap > 0) {
    const note = (
      <>
        {SONG_FACT_LABELS.gapBetween} <ShowDateLink show={plays.longestGap.from} /> and <ShowDateLink show={plays.longestGap.show} />
      </>
    );
    tiles.push({ label: SONG_FACT_LABELS.gap, value: showsText(plays.longestGap.gap), note });
  }
  return <FactTiles tiles={tiles} />;
}

/** The summary lines that the tiles do not hold: the segments, the heard rows, the first time heard. */
export function PlaySummary({ plays }: { plays: PublicPerformances }) {
  const lines = playSummaryLines(
    {
      timesPlayed: plays.total,
      segmentCount: plays.segmentCount,
      heardCount: plays.heardCount,
      debut: plays.first && dateOf(plays.first),
      last: plays.last && dateOf(plays.last),
      firstHeard: plays.firstHeard && { date: dateOf(plays.firstHeard.show), how: plays.firstHeard.how },
    },
    { dates: false },
  );
  if (plays.total === 0 && lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 text-body" id="play-summary">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="text-small">{SETLIST_COUNT_NOTE}</p>
    </div>
  );
}

/**
 * Every time the song was played: every instance in one full-width table, the counted
 * plays and the rows that do not count (fragments, quotes, teases, soundchecks, aborted starts).
 * A row that does not count is muted, says its kind in a small label by its date and has no gap; it sorts with the
 * others and stays muted. Every column sorts in the browser (`PerformanceTable`, HSA-557).
 */
export function Performances({ plays }: { plays: PublicPerformances }) {
  return (
    <ListSection
      id={PERFORMANCES_ANCHOR}
      title={PERFORMANCES_TITLE}
      total={plays.rows.length}
      empty={NO_PERFORMANCE_LINE}
      intro={PERFORMANCES_INTRO}
      table={<Table rows={plays.rows} anchor={PERFORMANCES_ANCHOR} />}
    />
  );
}
