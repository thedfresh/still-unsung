import Link from "next/link";
import type { PublicPerformance, PublicPerformances } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { NO_PERFORMANCE_LINE, PERFORMANCES_INTRO, SETLIST_COUNT_NOTE, PERFORMANCES_TITLE, PERFORMANCE_COLUMNS, SONG_FACT_LABELS, SORT_BY_LABEL, gapCellText, performanceNotes, playSummaryLines, showsText } from "@/lib/data/wording";
import { DataTable, type DataColumn } from "@/components/ui/data-table";
import { ListSection } from "@/components/ui/list/list-section";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowDateLink, showDateText } from "@/components/ui/list/show-date";
import { VenueLine } from "@/components/ui/list/venue-line";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { SMALL_LINK, TITLE_LINK } from "@/components/ui/styles";
import { nextOrder, type PerformanceOrder, type PerformanceSort } from "@/lib/works/performance-order";

/** The address of a view of a song page: the sort, its direction and the page, in the address. */
function viewHref(slug: string, order: PerformanceOrder, page = 1): string {
  const params = new URLSearchParams();
  if (order.sort !== "date") params.set("sort", order.sort);
  if (order.dir !== "asc") params.set("dir", order.dir);
  if (page > 1) params.set("page", String(page));
  const text = params.toString();
  return `${publicHref("Work", slug) ?? ""}${text ? `?${text}` : ""}#performances-section`;
}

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

/** The columns, with the Date, Band and Gap headings as links that sort; a second click reverses. */
function columnsFor(slug: string, order: PerformanceOrder): DataColumn[] {
  const sortBy = (column: PerformanceSort): DataColumn["sort"] => ({
    href: viewHref(slug, nextOrder(order, column)),
    sorted: order.sort !== column ? null : order.dir === "asc" ? "ascending" : "descending",
  });
  return [
    { key: "date", label: PERFORMANCE_COLUMNS.date, className: "whitespace-nowrap", sort: sortBy("date") },
    { key: "band", label: PERFORMANCE_COLUMNS.band, sort: sortBy("band") },
    { key: "venue", label: PERFORMANCE_COLUMNS.venue },
    { key: "set", label: PERFORMANCE_COLUMNS.set },
    { key: "before", label: PERFORMANCE_COLUMNS.before },
    { key: "after", label: PERFORMANCE_COLUMNS.after },
    { key: "gap", label: PERFORMANCE_COLUMNS.gap, align: "end", sort: sortBy("gap") },
    { key: "notes", label: PERFORMANCE_COLUMNS.notes },
  ];
}

/** One performance as the cells of a table row. */
function cellsOf(row: PublicPerformance) {
  return {
    date: <ShowDateLink show={row.show} segmentId={row.segmentId} />,
    band: row.band ? <RecordName kind="Band" name={row.band.name} slug={row.band.slug} small /> : "—",
    venue: <VenueLine line={row.show.placeLine} certainty={row.show.placeCertainty} />,
    set: row.set ?? "—",
    before: <Side side={row.before} />,
    after: <Side side={row.after} />,
    gap: gapCellText(row.gap),
    notes: performanceNotes(row).join("; "),
  };
}

/**
 * Every time the song was played: every instance in one full-width table, the counted
 * plays and the rows that do not count (fragments, quotes, teases, soundchecks, aborted starts).
 * A row that does not count is muted, says its kind in Notes and has no gap. Under 640 px each row
 * is a block (`DataTable`) and the headings are hidden, so a line of sort links stands in for them.
 * The sort is a link, so it works with no JavaScript.
 */
export function Performances({ plays, slug, query }: { plays: PublicPerformances; slug: string; query: PerformanceOrder }) {
  const title = PERFORMANCES_TITLE;
  const columns = columnsFor(slug, query);
  return (
    <ListSection
      id="performances-section"
      title={title}
      record={{ kind: "Work", slug }}
      total={plays.rowCount}
      empty={NO_PERFORMANCE_LINE}
      intro={PERFORMANCES_INTRO}
      controls={
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small sm:hidden">
          <span>{SORT_BY_LABEL}</span>
          {columns.flatMap((column) =>
            column.sort?.href ? (
              <Link key={column.key} href={column.sort.href} className={SMALL_LINK}>
                {column.label}
                {column.sort.sorted === "ascending" ? " ▲" : column.sort.sorted === "descending" ? " ▼" : ""}
              </Link>
            ) : (
              []
            ),
          )}
        </p>
      }
      table={<DataTable caption={title} columns={columns} rows={plays.rows.map((row) => ({ key: `${row.show.id}-${row.segmentId}`, cells: cellsOf(row), muted: row.kind !== "played", band: row.showBand }))} />}
      page={plays.page}
      pages={plays.pages}
      label="Pages of performances"
      pageHref={(n) => viewHref(slug, query, n)}
    />
  );
}
