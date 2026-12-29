import { BAND_GROUP_LABELS } from "@/lib/band-group";
import { groupThemeClass } from "@/lib/band-theme";
import { CHART_FIRST_YEAR, CHART_LAST_YEAR, type YearChart } from "@/lib/data/counting/year-chart";
import { YEAR_CHART_WORDS } from "@/lib/data/wording";

/** The years named under the bars: each decade. */
const AXIS_YEARS = [1970, 1980, 1990, 2000, 2010];

/** The share of the chart's width before a year's bar, in per cent. */
const leftOf = (year: number) => `${(((year - CHART_FIRST_YEAR) / (CHART_LAST_YEAR - CHART_FIRST_YEAR + 1)) * 100).toFixed(2)}%`;

/**
 * The year chart of a song page (HSA-664), at the bottom edge of the tinted header: one bar for
 * each year, stacked in the band colours (`band-<group>`, the bar colour), with the highest
 * count named over its bar and the decades under the bars. Plain server HTML and CSS, with no
 * chart library and no script. The bars are hidden from a screen reader; the list after them
 * gives each year with a performance, and its count by band. The counts and the rule for when
 * the chart shows are the counting module's (`yearChart`); this only draws them.
 */
export function YearChartBars({ chart }: { chart: YearChart }) {
  const name = YEAR_CHART_WORDS.name(CHART_FIRST_YEAR, CHART_LAST_YEAR);
  const labelled = chart.years.find((year) => year.total === chart.highest)?.year;
  return (
    <figure data-year-chart className="m-0 pt-5" aria-labelledby="year-chart-name">
      <figcaption id="year-chart-name" className="sr-only">
        {name}
      </figcaption>
      <div aria-hidden="true">
        <div className="flex h-16 items-end gap-px border-b-2 border-band-bar sm:h-24 sm:gap-0.5">
          {chart.years.map((year) => (
            <div key={year.year} title={YEAR_CHART_WORDS.bar(year.year, year.total)} className="relative flex h-full flex-1 flex-col-reverse">
              {year.year === labelled && <span className="absolute bottom-full left-1/2 -translate-x-1/2 text-label font-semibold text-body">{year.total}</span>}
              {year.parts.map((part) => (
                <div key={part.group} className={`${groupThemeClass(part.group)} min-h-0.75 bg-band-bar`} style={{ height: `${(part.count / chart.highest) * 100}%` }} />
              ))}
            </div>
          ))}
        </div>
        <div className="relative h-7 pt-1 text-label text-body">
          {AXIS_YEARS.map((year) => (
            <span key={year} className="absolute" style={{ left: leftOf(year) }}>
              {year}
            </span>
          ))}
        </div>
      </div>
      <ul role="list" className="sr-only">
        {chart.years
          .filter((year) => year.total > 0)
          .map((year) => (
            <li key={year.year}>
              {YEAR_CHART_WORDS.bar(year.year, year.total)}
              {year.parts.length > 1 && ` (${year.parts.map((part) => `${BAND_GROUP_LABELS[part.group]} ${part.count}`).join(", ")})`}
            </li>
          ))}
      </ul>
    </figure>
  );
}
