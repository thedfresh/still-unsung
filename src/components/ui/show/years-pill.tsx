"use client";

import Link from "next/link";
import { Chevron } from "./pill";
import { periodFilterHref, type BrowserFilter, type YearCount } from "@/lib/shows/show-filters";
import { periodPath, yearPeriod } from "@/lib/shows/period";
import { showCountWords } from "@/lib/shows/show-list";

// The Years pill of the pill row and its year chart (HSA-618). The years are a span: a single
// year has its own page, so the chart's bars link there.

const OUTLINE = "inline-flex min-h-9 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-pill border bg-cream pr-0.5 pl-3 text-small font-medium text-ink";
// The select lies over the visible year and chevron, with no paint: a tap anywhere on it opens the
// native picker. 16 px on a touch screen: a smaller picker makes iOS zoom the page when it opens.
const PICKER = "absolute inset-0 size-full cursor-pointer appearance-none opacity-0 pointer-coarse:text-base";

/** One year picker (HSA-624): the year and a chevron set the width; the native select lies over them. */
function YearPicker({ label, value, choices, onPick }: { label: string; value: number; choices: readonly YearCount[]; onPick: (year: number) => void }) {
  return (
    <span className="relative inline-flex min-h-8 items-center rounded-control pl-1 tabular-nums hover:bg-sand has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-gold-darker">
      <span data-year-text>{value}</span>
      <Chevron className="text-gold-darker" />
      <select aria-label={label} value={value} onChange={(event) => onPick(Number(event.target.value))} className={PICKER}>
        {choices.map((choice) => (
          <option key={choice.year} value={choice.year}>
            {choice.year}
          </option>
        ))}
      </select>
    </span>
  );
}

/** The chart button's mark: three bars. */
function ChartMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="currentColor">
      <rect x="2" y="8" width="3" height="6" rx="0.5" />
      <rect x="6.5" y="3" width="3" height="11" rx="0.5" />
      <rect x="11" y="6" width="3" height="8" rx="0.5" />
    </svg>
  );
}

/**
 * The Years pill (HSA-618), first in the row: two native pickers in one pill outline, "1977 – 1980"
 * with a chevron after each year, each listing only the years with shows, with no counts (`yearChoices`). A change
 * goes at once (`onYears`), with no panel and no Done; From never passes To. The outline is dark
 * gold when a span is set. A month or day page puts its words first (`label`); on a year page the pickers read the year. The button at the end
 * switches the year chart (`chartId`) on and off.
 */
export function YearsPill({ choices, from, to, set, label, chart, chartId, onChart, onYears }: { choices: readonly YearCount[]; from: number; to: number; set: boolean; label?: string; chart: boolean; chartId: string; onChart: () => void; onYears: (from: number, to: number) => void }) {
  return (
    <span data-pill="years" role="group" aria-label="Years" className={`${OUTLINE} ${set ? "border-gold-darker" : "border-tan"}`}>
      {label && <span className="pr-1 font-semibold">{label}</span>}
      <YearPicker label="From year" value={from} choices={choices} onPick={(year) => onYears(year, Math.max(year, to))} />
      <span aria-hidden="true" className="text-muted">
        –
      </span>
      <YearPicker label="To year" value={to} choices={choices} onPick={(year) => onYears(Math.min(year, from), year)} />
      <button
        type="button"
        aria-pressed={chart}
        aria-controls={chart ? chartId : undefined}
        aria-label="Chart of shows per year"
        title="Chart of shows per year"
        onClick={onChart}
        className={`ml-0.5 inline-flex size-8 cursor-pointer items-center justify-center rounded-pill ${chart ? "bg-gold-darker text-paper" : "text-gold-darker hover:bg-sand"}`}
      >
        <ChartMark />
      </button>
    </span>
  );
}

/** The address a bar opens: its year's page, with the row's other filters. */
export function yearPageHref(year: number, filter: BrowserFilter): string {
  return periodFilterHref(periodPath(yearPeriod(year)), filter);
}

/** The years between two labels under the chart: five for Hunter's 59 years, more for a longer span, so labels never overlap. */
export function yearLabelStep(years: number): number {
  return [5, 10, 25, 50, 100].find((step) => years / step <= 12) ?? 100;
}

/**
 * The year chart (HSA-618), under the whole row at full width: one bar per year of the span, a gap
 * for a year with no show. Bars in the chosen span are dark gold, the rest tan. Each bar links to
 * its year's page ("1978: 109 shows"). Year labels sit under their bars (`yearLabelStep`); a phone
 * shows every other one.
 */
export function YearChart({ id, bars, from, to, filter }: { id: string; bars: readonly (YearCount & { hasShows: boolean })[]; from: number; to: number; filter: BrowserFilter }) {
  const most = Math.max(1, ...bars.map((bar) => bar.count));
  const step = yearLabelStep(bars.length);
  // A long span (test data) has no room for a gap between its bars.
  const gap = bars.length > 120 ? "" : "gap-px";
  return (
    <div id={id} data-year-chart className="mt-2 rounded-card border border-tan bg-cream px-3 pt-3 pb-1">
      <ul aria-label="Shows per year" className={`flex h-24 items-end ${gap}`}>
        {bars.map((bar) => {
          const fill = (
            <span
              aria-hidden="true"
              className={`block w-full rounded-t-sm ${bar.year >= from && bar.year <= to ? "bg-gold-darker" : "bg-tan"}`}
              style={{ height: bar.count === 0 ? 0 : `max(2px, ${(bar.count / most) * 100}%)` }}
            />
          );
          if (!bar.hasShows) return <li key={bar.year} aria-hidden="true" className="h-full min-w-0 flex-1" />;
          const words = `${bar.year}: ${showCountWords(bar.count)}`;
          return (
            <li key={bar.year} className="flex h-full min-w-0 flex-1">
              <Link href={yearPageHref(bar.year, filter)} aria-label={words} title={words} className="flex h-full w-full items-end hover:opacity-75 focus-visible:outline-2 focus-visible:outline-gold-darker">
                {fill}
              </Link>
            </li>
          );
        })}
      </ul>
      <div aria-hidden="true" className={`flex h-5 ${gap} text-label text-muted tabular-nums`}>
        {bars.map((bar) => (
          <span key={bar.year} className="relative min-w-0 flex-1">
            {bar.year % step === 0 && <span className={`absolute top-0.5 left-1/2 -translate-x-1/2 ${bar.year % (2 * step) === 0 ? "" : "hidden sm:inline"}`}>{bar.year}</span>}
          </span>
        ))}
      </div>
    </div>
  );
}
