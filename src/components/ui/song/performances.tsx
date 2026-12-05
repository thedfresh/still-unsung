import Link from "next/link";
import type { PublicPerformance, PublicPerformances, PublicShowLabel } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { gapText, isoDateText, playSummaryLines, publicDate } from "@/lib/data/wording";
import { ListSection } from "@/components/ui/list/list-section";
import { VenueLine } from "@/components/ui/list/venue-line";
import { LINK, SMALL_LINK } from "@/components/ui/styles";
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

/** The song next to a performance: a link to its page when it has one. */
function Side({ label, side }: { label: string; side: PublicPerformance["before"] }) {
  if (!side) return null;
  return (
    <span>
      {label}{" "}
      {side.href ? (
        <Link href={side.href} className={SMALL_LINK}>
          {side.title}
        </Link>
      ) : (
        side.title
      )}
    </span>
  );
}

/** The word that marks a row that is not a plain play: heard only, or probably played. */
function markOf(row: PublicPerformance): string | null {
  if (row.kind !== "played") return row.kind === "aborted" ? "aborted start" : row.kind;
  return row.probable ? "probably played" : null;
}

/** One performance: the show (linked at that song), the songs on each side and the gap. */
function Row({ row }: { row: PublicPerformance }) {
  const date = publicDate(row.show.date);
  const show = publicHref("Show", row.show.slug);
  const label = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
  const mark = markOf(row);
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4">
      <span className="font-medium text-ink">
        {show ? (
          <Link href={`${show}#segment-${row.segmentId}`} className={LINK}>
            {label}
            <span className="sr-only">, open the show at this song</span>
          </Link>
        ) : (
          label
        )}
        {row.show.placeLine.length > 0 && ", "}
        <VenueLine line={row.show.placeLine} certainty={row.show.placeCertainty} className="font-normal text-body" />
        {mark && <span className="font-normal italic text-body"> ({mark})</span>}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
        <Side label="After" side={row.before} />
        <Side label="Before" side={row.after} />
        {row.kind === "played" && <span>{gapText(row.gap)}</span>}
      </span>
    </li>
  );
}

/** A show's date for the summary lines: the quotable `YYYY-MM-DD` form, else the date in words. */
const dateOf = (show: PublicShowLabel) => isoDateText(show.date) ?? publicDate(show.date).text;

/** The summary lines (P8): the layers in one line, the debut and last play, and the first time it was heard. */
export function PlaySummary({ plays }: { plays: PublicPerformances }) {
  const lines = playSummaryLines({
    timesPlayed: plays.total,
    segmentCount: plays.segmentCount,
    heardCount: plays.heardCount,
    debut: plays.first && dateOf(plays.first),
    last: plays.last && dateOf(plays.last),
    firstHeard: plays.firstHeard && { date: dateOf(plays.firstHeard.show), how: plays.firstHeard.how },
  });
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 text-body" id="play-summary">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}

/**
 * Every time the song was played (P8), one row per show, by the counting rules. The checkbox is a
 * link to the view with the heard rows (fragments, quotes, teases, soundchecks): each marked, with
 * no gap. The sort is a link too, so both work with no JavaScript.
 */
export function Performances({ plays, slug, query }: { plays: PublicPerformances; slug: string; query: Pick<SongPageQuery, "all" | "sort"> }) {
  const toggled = { ...query, all: !query.all };
  const resorted = { ...query, sort: query.sort === "gap" ? ("date" as const) : ("gap" as const) };
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap gap-x-6 gap-y-1 text-small">
        <Link href={viewHref(slug, toggled)} className={SMALL_LINK}>
          {query.all ? "☑" : "☐"} Include fragments, quotes, teases and soundchecks
        </Link>
        <Link href={viewHref(slug, resorted)} className={SMALL_LINK}>
          {query.sort === "gap" ? "Sort by date" : "Sort by gap"}
        </Link>
      </p>
      <ListSection
        id="performances-section"
        title={query.all ? "Every time played or heard" : "Every time played"}
        record={{ kind: "Work", slug }}
        total={plays.rowCount}
        empty="The archive records no performance of this song yet."
        intro={`One line per show. ${query.all ? "A heard row is marked and has no gap. " : "Fragments, teases and aborted starts are not counted. "}A gap is the number of shows in the archive since the song was last played.`}
        rows={plays.rows.map((row) => (
          <Row key={`${row.show.id}-${row.segmentId}`} row={row} />
        ))}
        page={plays.page}
        pages={plays.pages}
        label="Pages of performances"
        pageHref={(n) => viewHref(slug, query, n)}
      />
    </div>
  );
}
