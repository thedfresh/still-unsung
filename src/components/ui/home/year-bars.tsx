import Link from "next/link";
import { yearBarsText, yearShowsText } from "@/lib/data/wording";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import { COUNTS_NOTE } from "@/lib/site-config";
import { barPercent } from "./bar-scale";

/**
 * "Browse by year" on the homepage (round 3, HSA-390): one column per year with shows, each a
 * bar as high as the year's number of shows, the year and the count. Each column is a link to
 * the year page, named "1978, 108 shows"; the bar, the year and the count as drawn are hidden
 * from screen readers, so the name is read once. The counts are
 * the shows index's (`countByYear`, with `datedTotal`); this component counts nothing. 14 columns on a wide screen,
 * 10 on a tablet, 7 on a phone; the grid never scrolls sideways.
 */
export function YearBars({ years, datedTotal }: { years: readonly { year: number; count: number }[]; datedTotal: number }) {
  if (years.length === 0) return null;
  const most = Math.max(...years.map((one) => one.count));
  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Years with shows">
        <ul role="list" className="grid grid-cols-7 auto-rows-fr items-stretch gap-x-1.5 gap-y-4 sm:grid-cols-10 lg:grid-cols-14 lg:gap-x-2">
          {years.map(({ year, count }) => (
            <li key={year} className="min-w-0 h-full">
              {/* The name is the screen-reader text; the bar, the year and the count are what a sighted reader sees. `relative` keeps the screen-reader text inside the link. */}
              <Link href={periodPath(yearPeriod(year))} className="group relative flex h-full min-h-11 flex-col items-stretch justify-end gap-1 text-center leading-tight tabular-nums">
                <span className="sr-only">{yearShowsText(year, count)}</span>
                <span aria-hidden="true" className="flex h-18 items-end">
                  <span className="w-full rounded-t bg-gold-dark group-hover:bg-gold-darker" style={{ height: `${barPercent(count, most)}%` }} />
                </span>
                <span aria-hidden="true" className="text-small font-semibold text-ink group-hover:text-gold-darker">
                  {year}
                </span>
                <span aria-hidden="true" className="text-label text-muted">
                  {count}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="text-small text-body">
        {yearBarsText(datedTotal, years.length)} {COUNTS_NOTE}
      </p>
    </div>
  );
}
