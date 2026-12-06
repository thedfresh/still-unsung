import Link from "next/link";
import { showsText } from "@/lib/data/wording";
import { ScrollRow } from "./scroll-row";

/**
 * The year strip at the top of a year list (HSA-385): every year with shows, with its count, each
 * a link to its year page. The year on view is marked with `aria-current` and a dark fill, never
 * by colour alone. On a phone the strip is one row that scrolls sideways; on wider screens it
 * wraps. The row opens scrolled to the year on view. Nothing else on the page scrolls sideways.
 */
export function YearStrip({
  years,
  current,
  currentIsPage = false,
  href,
}: {
  years: readonly { year: number; count: number }[];
  /** The year on view; null where no year is on view (the homepage, HSA-387). */
  current: number | null;
  /** True on the year's own page; false on a month or day list inside the year. */
  currentIsPage?: boolean;
  href: (year: number) => string;
}) {
  if (years.length === 0) return null;
  return (
    // `contain: inline-size`: the strip takes the page's width and never widens the page to fit its row.
    <nav aria-label="Years with shows" className="w-full min-w-0 [contain:inline-size]">
      {/* `relative`: the screen-reader text of each year stays inside the scrolling row, so it never widens the page. */}
      <ScrollRow className="relative flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible">
        {years.map(({ year, count }) => {
          const here = year === current;
          return (
            <li key={year} className="shrink-0">
              <Link
                href={href(year)}
                aria-current={here ? (currentIsPage ? "page" : "true") : undefined}
                className={`flex min-h-11 min-w-14 flex-col items-center justify-center rounded-control border px-2 py-1 leading-tight ${
                  here ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink hover:bg-sand"
                }`}
              >
                <span className="text-small font-semibold">{year}</span>
                <span className="text-label" aria-hidden="true">
                  {count}
                </span>
                <span className="sr-only">{`, ${showsText(count)}`}</span>
              </Link>
            </li>
          );
        })}
      </ScrollRow>
    </nav>
  );
}
