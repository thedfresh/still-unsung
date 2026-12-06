import Link from "next/link";
import type { PublicPerformance, PublicPerformances, PublicShowLabel } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { PERFORMANCE_COLUMNS, SONG_FACT_LABELS, gapCellText, isoDateText, performanceNotes, playSummaryLines, publicDate, showsText } from "@/lib/data/wording";
import { DataTable, type DataColumn } from "@/components/ui/data-table";
import { ListSection } from "@/components/ui/list/list-section";
import { RecordName } from "@/components/ui/list/record-name";
import { VenueLine } from "@/components/ui/list/venue-line";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { SMALL_LINK, TITLE_LINK } from "@/components/ui/styles";
import type { SongPageQuery } from "@/lib/validation/song-list";

/** The address of a view of a song page: the checkbox, the sort and the page, in the address. */
function viewHref(slug: string, query: Pick<SongPageQuery, "all" | "sort">, page = 1): string {
  const params = new URLSearchParams();
  if (query.all) params.set("all", "1");
  if (query.sort !== "date") params.set("sort", query.sort);
  if (page > 1) params.set("page", String(page));
  const text = params.toString();
  return `${publicHref("Work", slug) ?? ""}${text ? `?${text}` : ""}#performances-section`;
}

/** A show's date: the quotable `YYYY-MM-DD` form, else the date in words. */
const dateOf = (show: PublicShowLabel) => isoDateText(show.date) ?? publicDate(show.date).text;

/** A show's date as a link to the show, at the song when `segmentId` is given. Plain text when the show has no page. */
function ShowDateLink({ show, segmentId }: { show: PublicShowLabel; segmentId?: number }) {
  const href = publicHref("Show", show.slug);
  const iso = publicDate(show.date).iso;
  const label = iso ? <time dateTime={iso}>{dateOf(show)}</time> : dateOf(show);
  if (!href) return label;
  return (
    <Link href={segmentId ? `${href}#segment-${segmentId}` : href} className={`${TITLE_LINK} inline-flex min-h-6 items-center`}>
      {label}
      {segmentId !== undefined && <span className="sr-only">, open the show at this song</span>}
    </Link>
  );
}

/**
 * The four key facts of the song page (P10), from the counting module: times played, the first and
 * the last play, and the longest gap. A song played once has one "only" tile in place of first and
 * last, and no gap. A longest gap of 0 shows has no tile. A song never played has no tiles.
 */
export function SongTiles({ plays }: { plays: PublicPerformances }) {
  if (plays.total === 0 || !plays.first || !plays.last) return null;
  const tiles: FactTile[] = [{ label: SONG_FACT_LABELS.played, value: showsText(plays.total) }];
  if (plays.total === 1) tiles.push({ label: SONG_FACT_LABELS.only, value: <ShowDateLink show={plays.first} /> });
  else tiles.push({ label: SONG_FACT_LABELS.first, value: <ShowDateLink show={plays.first} /> }, { label: SONG_FACT_LABELS.last, value: <ShowDateLink show={plays.last} /> });
  if (plays.longestGap && plays.longestGap.gap > 0) {
    const ends = <ShowDateLink show={plays.longestGap.show} />;
    tiles.push({ label: SONG_FACT_LABELS.gap, value: showsText(plays.longestGap.gap), note: <>{SONG_FACT_LABELS.gapEnds} {ends}</> });
  }
  return <FactTiles tiles={tiles} />;
}

/** The summary lines (P8) that the tiles do not hold: the segments, the heard rows, the first time heard. */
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
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 text-body" id="play-summary">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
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

const COLUMNS: DataColumn[] = [
  { key: "date", label: PERFORMANCE_COLUMNS.date, className: "whitespace-nowrap" },
  { key: "band", label: PERFORMANCE_COLUMNS.band },
  { key: "venue", label: PERFORMANCE_COLUMNS.venue },
  { key: "set", label: PERFORMANCE_COLUMNS.set },
  { key: "before", label: PERFORMANCE_COLUMNS.before },
  { key: "after", label: PERFORMANCE_COLUMNS.after },
  { key: "gap", label: PERFORMANCE_COLUMNS.gap, align: "end" },
  { key: "notes", label: PERFORMANCE_COLUMNS.notes },
];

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
 * Every time the song was played (P8, P10), one row per show, by the counting rules, in a
 * full-width table. Under 640 px each row is a block (`DataTable`). The checkbox is a link to the
 * view with the heard rows (fragments, quotes, teases, soundchecks): each marked, with no gap. The
 * sort is a link too, so both work with no JavaScript.
 */
export function Performances({ plays, slug, query }: { plays: PublicPerformances; slug: string; query: Pick<SongPageQuery, "all" | "sort"> }) {
  const toggled = { ...query, all: !query.all };
  const resorted = { ...query, sort: query.sort === "gap" ? ("date" as const) : ("gap" as const) };
  const title = query.all ? "Every time played or heard" : "Every time played";
  return (
    <ListSection
      id="performances-section"
      title={title}
      record={{ kind: "Work", slug }}
      total={plays.rowCount}
      empty="The archive records no performance of this song yet."
      intro={`One line per show. ${query.all ? "A heard row is marked and has no gap. " : "Fragments, teases and aborted starts are not counted. "}Gap: the number of shows in the archive since the song was last played.`}
      controls={
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-small">
          <Link href={viewHref(slug, toggled)} className={SMALL_LINK}>
            {query.all ? "☑" : "☐"} Include fragments, quotes, teases and soundchecks
          </Link>
          <Link href={viewHref(slug, resorted)} className={SMALL_LINK}>
            {query.sort === "gap" ? "Sort by date" : "Sort by gap"}
          </Link>
        </p>
      }
      table={<DataTable caption={title} columns={COLUMNS} rows={plays.rows.map((row) => ({ key: `${row.show.id}-${row.segmentId}`, cells: cellsOf(row) }))} />}
      page={plays.page}
      pages={plays.pages}
      label="Pages of performances"
      pageHref={(n) => viewHref(slug, query, n)}
    />
  );
}
