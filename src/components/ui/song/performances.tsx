import Link from "next/link";
import type { PublicPerformance, PublicPerformances } from "@/lib/data/public/work-types";
import { publicHref } from "@/lib/record-links";
import { placeText, publicDate } from "@/lib/shows/public-words";
import { gapText } from "@/lib/works/song-words";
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

/** One performance: the show (linked at that song), the songs on each side and the gap. */
function Row({ row }: { row: PublicPerformance }) {
  const date = publicDate(row.show.date);
  const place = placeText(row.show.placeName, row.show.placeCertainty);
  const show = publicHref("Show", row.show.slug);
  const label = date.iso ? <time dateTime={date.iso}>{date.text}</time> : date.text;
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
        {place && <span className="font-normal text-body">, {place}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
        <Side label="After" side={row.before} />
        <Side label="Before" side={row.after} />
        <span>{gapText(row.gap)}</span>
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
 * Every time the song was played (A3.3), one row per show in date order, by the counting rules.
 * The gap counts the shows in between; its rule is still open, so the section says so.
 */
export function Performances({ plays, pageHref }: { plays: PublicPerformances; pageHref: (page: number) => string }) {
  return (
    <section aria-labelledby="performances" id="performances-section" className="flex flex-col gap-2">
      <h2 id="performances" className={HEADING}>
        Every time played
      </h2>
      {plays.total === 0 ? (
        <p className="italic text-body">The archive records no performance of this song yet.</p>
      ) : (
        <>
          <p className="text-small text-body">
            One line per show. Fragments, teases and aborted starts are not counted. A gap is the number of shows in the
            archive since the song was last played. The counts are provisional: some counting rules are still open.
          </p>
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
