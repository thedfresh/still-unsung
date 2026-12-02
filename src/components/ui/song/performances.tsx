import Link from "next/link";
import type { PublicPerformance, PublicPerformances } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { placeText, publicDate, timeLabelText } from "@/lib/shows/public-words";
import { debutText, gapText } from "@/lib/works/song-words";
import { HEADING, LINK, SMALL_LINK } from "./song-sections";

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

/** One row: the show (linked at that song, with its time label), the songs on each side and the gap. */
function Row({ row }: { row: PublicPerformance }) {
  const date = publicDate(row.show.date);
  const place = placeText(row.show.placeName, row.show.placeCertainty);
  const show = publicHref("Show", row.show.slug);
  const when = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
  const label = (
    <>
      {when}
      {timeLabelText(row.show.timeLabel)}
    </>
  );
  const anchor = row.segmentId === null ? "" : `#segment-${row.segmentId}`;
  return (
    <li className={`flex flex-col gap-0.5 border-b border-line py-2 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4${row.kind === "played" ? "" : " italic"}`}>
      <span className="font-medium text-ink">
        {show ? (
          <Link href={`${show}${anchor}`} className={LINK}>
            {label}
            <span className="sr-only">, open the show at this song</span>
          </Link>
        ) : (
          label
        )}
        {place && <span className="font-normal text-body">, {place}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
        <Side label="After" side={row.before} />
        <Side label="Before" side={row.after} />
        <span>{gapText(row)}</span>
      </span>
    </li>
  );
}

/** Plain links to the other pages of a long list: they work with no JavaScript. */
export function Pager({ page, pages, href, label }: { page: number; pages: number; href: (page: number) => string; label: string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-3 text-small">
      {page > 1 && (
        <Link href={href(page - 1)} rel="prev" className={SMALL_LINK}>
          Previous page
        </Link>
      )}
      <span>
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link href={href(page + 1)} rel="next" className={SMALL_LINK}>
          Next page
        </Link>
      )}
    </nav>
  );
}

/**
 * The checkbox "Include fragments, quotes and teases". The choice is kept in the address
 * (`fragments=1`): a plain form with a button, so it works with no JavaScript.
 */
function FragmentsChoice({ action, checked }: { action: string; checked: boolean }) {
  return (
    <form method="get" action={action} className="flex flex-wrap items-center gap-3 text-small">
      <label className="flex min-h-6 items-center gap-2">
        <input type="checkbox" name="fragments" value="1" defaultChecked={checked} className="size-4" />
        Include fragments, quotes and teases
      </label>
      <button type="submit" className="min-h-6 rounded border border-line px-2 py-0.5 text-ink">
        Update the list
      </button>
    </form>
  );
}

/**
 * Every time the song was played (A3.3; user, 2026-12-01), one row per show in the show order, from
 * the counting module. By default every counted play, with its gap; the checkbox adds the
 * fragments, quotes and teases in date order, with no gap. The debut, and "first heard" when a
 * fragment or quote came first, sit above the list.
 */
export function Performances({ plays, pageHref, action }: { plays: PublicPerformances; pageHref: (page: number) => string; action: string }) {
  const debut = debutText(plays);
  return (
    <section aria-labelledby="performances" id="performances-section" className="flex flex-col gap-2">
      <h2 id="performances" className={HEADING}>
        Every time played
      </h2>
      {debut && <p className="text-body">{debut}</p>}
      {plays.total === 0 && plays.firstHeard === null ? (
        <p className="italic text-body">The archive records no performance of this song yet.</p>
      ) : (
        <>
          <p className="text-small text-body">
            One line per show. Fragments, teases, aborted starts and quotes are not counted. A gap is the number of shows
            with a known setlist since the song was last played. The counts are provisional: some counting rules are still
            open.
          </p>
          <FragmentsChoice action={action} checked={plays.withFragments} />
          {plays.rows.length === 0 && (
            <p className="italic text-body">No counted plays; tick the box to see fragments, quotes and teases.</p>
          )}
          <ol role="list">
            {plays.rows.map((row) => (
              <Row key={row.show.id} row={row} />
            ))}
          </ol>
          <Pager page={plays.page} pages={plays.pages} href={pageHref} label="Pages of performances" />
        </>
      )}
    </section>
  );
}
