import Link from "next/link";
import { TITLE_LINK, SMALL_LINK } from "@/components/ui/styles";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { RecordingMark } from "./recording-mark";
import { UncertainMark } from "@/components/ui/uncertain-mark";

/** One slim row: the date as the link to the show, the place and an unusual kind, the band with its dot, the marks. */
function Row({ row, flags }: { row: ShowRow; flags: ShowFlags | undefined }) {
  const date = row.date ?? "Date not known";
  return (
    <li data-show-row={row.id} className={`${row.theme} grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b border-line px-3 py-2 last:border-b-0 sm:grid-cols-[7.5rem_minmax(0,1fr)_11rem_7rem] sm:items-center`}>
      <span className="font-semibold tabular-nums">
        {row.href ? (
          <Link href={row.href} prefetch={false} className={TITLE_LINK}>
            {date}
          </Link>
        ) : (
          date
        )}
        {row.time && <span className="font-normal text-small text-body">{` · ${row.time}`}</span>}
        <UncertainMark doubt={row.dateDoubt} quiet />
      </span>
      <span className="col-span-2 min-w-0 text-ink sm:col-span-1">
        {row.place || "Place not known"}
        {[row.kind, row.status].filter(Boolean).map((words) => (
          <span key={words} className="text-body">{` · ${words}`}</span>
        ))}
      </span>
      <span className="flex min-w-0 items-center gap-2 text-small text-body">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-band-bar" />
        {row.band ?? "Band not known"}
      </span>
      <span className="flex items-center justify-end gap-2 text-small text-muted">
        {flags?.rec && <RecordingMark className="" />}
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
