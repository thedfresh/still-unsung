import Link from "next/link";
import type { ReactNode } from "react";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { dateWithTime } from "@/lib/data/wording/times";
import { UncertainMark } from "@/components/ui/uncertain-mark";

/**
 * The date cell of a slim row: the date as the link to the show, a second show's time in the
 * date's own type (plan log, 2026-12-29), the date's doubt. It never wraps.
 */
function showRowDate(row: Pick<ShowRow, "href" | "date" | "time" | "dateDoubt">): ReactNode {
  const date = dateWithTime(row.date ?? "Date not known", null);
  return (
    <span className="row-date">
      {row.href ? (
        <Link href={row.href} prefetch={false} className="card-link">
          {date}
        </Link>
      ) : (
        date
      )}
      {row.time && ` (${row.time})`}
      <UncertainMark doubt={row.dateDoubt} />
    </span>
  );
}

/** The place cell of a slim row: the whole place line as one link to the show's place, with the "?" mark after a doubtful venue. */
function showRowPlace(row: Pick<ShowRow, "place" | "placeHref" | "placeDoubt">): ReactNode {
  const venue = row.placeDoubt?.venue ?? "";
  const words = (
    <>
      {venue}
      <UncertainMark doubt={row.placeDoubt?.words} />
      {row.place.slice(venue.length)}
    </>
  );
  if (!row.place) return <span className="row-place">Place not known</span>;
  return (
    <span className="row-place">
      {row.placeHref ? (
        <Link href={row.placeHref} prefetch={false} className="card-link">
          {words}
        </Link>
      ) : (
        words
      )}
    </span>
  );
}

/**
 * The first three cells of a slim row, in the order of every list of shows (user, 2026-12-23): the
 * date with its marks, the place, then the band with an unusual kind or status after it. Also the
 * tapes page's rows (HSA-627).
 */
export function showRowCells(row: ShowRow): ReactNode {
  return (
    <>
      {showRowDate(row)}
      {showRowPlace(row)}
      <span className="row-band">
        {row.band ?? "Band not known"}
        {[row.kind, row.status].filter(Boolean).map((words) => ` · ${words}`).join("")}
      </span>
    </>
  );
}
