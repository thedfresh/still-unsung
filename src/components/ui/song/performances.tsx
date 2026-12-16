import Link from "next/link";
import type { PublicPerformance, PublicPerformances } from "@/lib/data/public/work-types";
import { NO_PERFORMANCE_LINE, PERFORMANCES_INTRO, SETLIST_COUNT_NOTE, PERFORMANCES_TITLE, PERFORMANCE_COLUMNS, SONG_FACT_LABELS, gapCellText, performanceNotes, playSummaryLines, showsText } from "@/lib/data/wording";
import { ListSection } from "@/components/ui/list/list-section";
import { showColumns, sortTableRows, type SortColumns } from "@/components/ui/list/sort-rows";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowDateLink, showDateText } from "@/components/ui/list/show-date";
import { SortTable, type SortColumn, type SortRow } from "@/components/ui/list/sort-table";
import { VenueLine } from "@/components/ui/list/venue-line";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { TITLE_LINK } from "@/components/ui/styles";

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

/** The song next to a performance: a link to its page when it has one, else its title, else a dash. */
function Side({ side }: { side: PublicPerformance["before"] }) {
  if (!side) return "—";
  return side.href ? (
    <Link href={side.href} className={TITLE_LINK}>
      {side.title}
    </Link>
  ) : (
    side.title
  );
}

/**
 * The columns: every one sorts (HSA-557). The keys "date", "band" and "gap" are the sorts of the
 * old server sort, so an old `?sort=gap&dir=desc` address keeps its sort. A number sorts high first.
 */
const COLUMNS: SortColumn[] = [
  { key: "date", label: PERFORMANCE_COLUMNS.date, className: "whitespace-nowrap", firstDir: "asc" },
  { key: "band", label: PERFORMANCE_COLUMNS.band, firstDir: "asc" },
  { key: "venue", label: PERFORMANCE_COLUMNS.venue, firstDir: "asc" },
  { key: "set", label: PERFORMANCE_COLUMNS.set, firstDir: "asc" },
  { key: "before", label: PERFORMANCE_COLUMNS.before, firstDir: "asc" },
  { key: "after", label: PERFORMANCE_COLUMNS.after, firstDir: "asc" },
  { key: "gap", label: PERFORMANCE_COLUMNS.gap, align: "end", firstDir: "desc" },
  { key: "notes", label: PERFORMANCE_COLUMNS.notes, firstDir: "asc" },
];

/** The table's own order: the show order, oldest first. */
const DEFAULTS = { sort: "date", dir: "asc" } as const;

/** One performance as the cells of a table row. */
function cellsOf(row: PublicPerformance) {
  return {
    date: <ShowDateLink show={row.show} />,
    band: row.band ? <RecordName kind="Band" name={row.band.name} slug={row.band.slug} small /> : "—",
    venue: <VenueLine line={row.show.placeLine} certainty={row.show.placeCertainty} />,
    set: row.set || "—",
    before: <Side side={row.before} />,
    after: <Side side={row.after} />,
    gap: gapCellText(row.gap),
    notes: performanceNotes(row).join("; "),
  };
}

/**
 * The rows of the table, in the show order, with what each column sorts by: the date by the show
 * order, a number as it is, a text in the name order. A row with nothing in a column sorts last.
 */
export function performanceRows(rows: readonly PublicPerformance[]): SortRow[] {
  const columns: SortColumns<PublicPerformance> = {
    ...showColumns((row) => row.band?.name ?? null, (row) => row.show.placeLine),
    set: (row) => row.set,
    before: (row) => row.before?.title ?? null,
    after: (row) => row.after?.title ?? null,
    gap: (row) => row.gap,
    notes: (row) => performanceNotes(row).join("; "),
  };
  return sortTableRows(rows, columns, (row) => ({ key: `${row.show.id}-${row.segmentId}`, cells: cellsOf(row), muted: row.kind !== "played", band: row.showBand }));
}

/**
 * Every time the song was played: every instance in one full-width table, the counted
 * plays and the rows that do not count (fragments, quotes, teases, soundchecks, aborted starts).
 * A row that does not count is muted, says its kind in Notes and has no gap; it sorts with the
 * others and stays muted. Every column sorts in the browser (`SortTable`, HSA-557).
 */
export function Performances({ plays }: { plays: PublicPerformances }) {
  return (
    <ListSection
      id="performances-section"
      title={PERFORMANCES_TITLE}
      total={plays.rows.length}
      empty={NO_PERFORMANCE_LINE}
      intro={PERFORMANCES_INTRO}
      table={<SortTable caption={PERFORMANCES_TITLE} columns={COLUMNS} defaults={DEFAULTS} anchor="performances-section" rows={performanceRows(plays.rows)} />}
    />
  );
}
