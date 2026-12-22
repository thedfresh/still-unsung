import Link from "next/link";
import type { ReactNode } from "react";
import { SMALL_LINK } from "@/components/ui/styles";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { HAS_RECORDING } from "@/lib/data/wording/shows";
import { dateWithTime } from "@/lib/data/wording/times";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { RECORDING_PATH } from "./recording-mark";
import { UncertainMark } from "@/components/ui/uncertain-mark";

/** The id of the headphones drawing, drawn once above the rows and used by each recording mark. */
const REC_SYMBOL = "show-rows-rec";

/** The headphones drawing of `RecordingMark`, once for the whole list: each row's mark points to it, so 800 rows do not repeat it. */
function RecordingSymbol() {
  return (
    <svg aria-hidden="true" className="hidden">
      <symbol id={REC_SYMBOL} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={RECORDING_PATH} />
      </symbol>
    </svg>
  );
}

/** The date cell of a slim row: the date as the link to the show, a second show's time and the date's doubt. */
function showRowDate(row: Pick<ShowRow, "href" | "date" | "time" | "dateDoubt">): ReactNode {
  const date = dateWithTime(row.date ?? "Date not known", null);
  return (
    <span className="font-semibold tabular-nums">
      {row.href ? (
        <Link href={row.href} prefetch={false} className="card-link">
          {date}
        </Link>
      ) : (
        date
      )}
      {row.time && <span className="font-normal text-small text-body">{` (${row.time})`}</span>}
      <UncertainMark doubt={row.dateDoubt} />
    </span>
  );
}

/** The place cell of a slim row: the place, with the "?" mark after a doubtful venue, then an unusual kind or status. */
function showRowPlace(row: Pick<ShowRow, "place" | "placeDoubt" | "kind" | "status">): ReactNode {
  const venue = row.placeDoubt?.venue ?? "";
  return (
    <span className="row-place">
      {venue}
      <UncertainMark doubt={row.placeDoubt?.words} />
      {row.place.slice(venue.length) || (venue ? null : "Place not known")}
      {[row.kind, row.status].filter(Boolean).map((words) => (
        <span key={words} className="text-body">{` · ${words}`}</span>
      ))}
    </span>
  );
}

/** The first three cells of a slim row: the date, the place and the band. Also the tapes page's rows (HSA-627). */
export function showRowCells(row: ShowRow): ReactNode {
  return (
    <>
      {showRowDate(row)}
      {showRowPlace(row)}
      <span className="row-band">{row.band ?? "Band not known"}</span>
    </>
  );
}

/**
 * One slim row: the date as the link to the show, the place and an unusual kind, the band with
 * its dot, the marks. Short classes (`show-row` and its parts, globals.css): /shows draws every show.
 */
function Row({ row, flags }: { row: ShowRow; flags: ShowFlags | undefined }) {
  return (
    <li data-show-row={row.id} className={`${row.theme} show-row`}>
      {showRowCells(row)}
      <span className="row-marks">
        {flags?.rec && (
          <svg role="img" aria-label={HAS_RECORDING} data-has-recording="" className="row-rec">
            <use href={`#${REC_SYMBOL}`} />
          </svg>
        )}
        {flags && !flags.setlist && "No setlist"}
      </span>
    </li>
  );
}

/**
 * The shows that pass, as slim rows grouped by year (HSA-592). Each year's heading links to its
 * year page, where the full setlists are; the shows with no known year come last, with no link.
 */
export function ShowRows({ rows, flags, shown }: { rows: readonly ShowRow[]; flags: readonly ShowFlags[]; shown: ReadonlySet<number> }) {
  const flagsOf = new Map(flags.map((one) => [one.id, one]));
  const groups = new Map<number | null, ShowRow[]>();
  for (const row of rows) {
    if (!shown.has(row.id)) continue;
    const year = flagsOf.get(row.id)?.year ?? null;
    groups.set(year, [...(groups.get(year) ?? []), row]);
  }
  const years = [...groups.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : a - b));
  return (
    <div className="flex flex-col gap-5">
      <RecordingSymbol />
      {years.map((year) => (
        <section key={year ?? "unknown"} className="flex flex-col gap-2" aria-label={year === null ? "Year not known" : String(year)}>
          <div className="flex flex-wrap items-baseline gap-x-4">
            <h2 className="font-display text-section font-semibold text-ink tabular-nums">{year ?? "Year not known"}</h2>
            {year !== null && (
              <Link href={`/shows/${year}`} prefetch={false} className={SMALL_LINK}>
                Full setlists on the {year} page →
              </Link>
            )}
          </div>
          <ol className="flex flex-col rounded-card border border-line bg-paper">
            {(groups.get(year) ?? []).map((row) => (
              <Row key={row.id} row={row} flags={flagsOf.get(row.id)} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
