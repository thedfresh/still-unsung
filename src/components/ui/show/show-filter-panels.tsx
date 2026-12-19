"use client";

import Link from "next/link";
import { useState } from "react";
import type { BandGroup } from "@/lib/band-group";
import { groupThemeClass } from "@/lib/band-theme";
import type { BandChip } from "@/lib/data/public/show-list-types";
import { listHref } from "@/lib/lists/address";
import { CONTROL, LINK } from "@/components/ui/styles";
import { showCountWords, SHOWS_LIST, yearRange } from "@/lib/shows/show-list";
import type { ShowListQuery, YearSpan } from "@/lib/validation/show-list";

/** What the bar needs from the list: the count, the year bars, the ends of the years and the band counts. */
export interface ShowFilterData {
  query: ShowListQuery;
  total: number;
  /** Each year's count under every filter but the years: the bar chart. */
  years: { year: number; count: number }[];
  span: YearSpan | null;
  bands: BandChip[];
}

/** The chart fills the years with no show only when the span is short enough to read as bars. */
const MAX_FILLED_YEARS = 120;

/** The bars of shows per year. A tap on a bar starts a range; a second tap ends it. The year boxes are the accessible way. */
function YearChart({ data, range, onPick }: { data: ShowFilterData; range: { from: number; to: number } | null; onPick: (year: number) => void }) {
  const counts = new Map(data.years.map((one) => [one.year, one.count]));
  const span = data.span;
  const years = span && span.last - span.first < MAX_FILLED_YEARS ? Array.from({ length: span.last - span.first + 1 }, (_, i) => span.first + i) : data.years.map((one) => one.year);
  const most = Math.max(1, ...counts.values());
  if (years.length === 0) return null;
  return (
    <div aria-hidden="true" className="flex flex-col gap-1">
      <div className="flex h-20 items-end gap-px" data-testid="year-chart">
        {years.map((year) => {
          const count = counts.get(year) ?? 0;
          const inRange = range !== null && year >= range.from && year <= range.to;
          return (
            <button
              key={year}
              type="button"
              tabIndex={-1}
              title={`${year}: ${showCountWords(count)}`}
              data-year={year}
              onClick={() => onPick(year)}
              className="flex h-full min-w-0 flex-1 cursor-pointer items-end"
            >
              <span className={`block w-full rounded-t-sm ${inRange ? "bg-band-ink" : "bg-band-bar opacity-50"}`} style={{ height: `${Math.max(count > 0 ? 4 : 1, (count / most) * 100)}%` }} />
            </button>
          );
        })}
      </div>
      <div className="flex justify-between text-label text-muted">
        <span>{years[0]}</span>
        <span>{years.at(-1)}</span>
      </div>
    </div>
  );
}

/**
 * The Years panel: From and To boxes, and the bar chart that fills them. The first tap on a bar
 * only marks the first year and fills both boxes; the second tap applies the range (HSA-591), so
 * nothing loads between the two taps.
 */
export function YearsPanel({ data, id, onPick }: { data: ShowFilterData; id: string; onPick: (from: number, to: number, done: boolean) => void }) {
  const current = yearRange(data.query.date);
  const [start, setStart] = useState<number | null>(null);
  const shown = start !== null ? { from: start, to: start } : current;
  function pick(year: number) {
    if (start === null) {
      setStart(year);
      onPick(year, year, false);
    } else {
      setStart(null);
      onPick(Math.min(start, year), Math.max(start, year), true);
    }
  }
  const box = (name: "from" | "to", label: string, value: number | undefined, placeholder: number | undefined) => (
    <label className="flex flex-col gap-1 text-small font-medium text-ink" htmlFor={`${id}-${name}`}>
      {label}
      <input
        id={`${id}-${name}`}
        name={name}
        type="text"
        inputMode="numeric"
        pattern="[0-9]{4}"
        maxLength={4}
        autoComplete="off"
        defaultValue={value === undefined ? "" : String(value)}
        placeholder={placeholder === undefined ? undefined : String(placeholder)}
        className={`${CONTROL} w-24`}
      />
    </label>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3">
        {box("from", "From", current?.from, data.span?.first)}
        {box("to", "To", current?.to, data.span?.last)}
      </div>
      <YearChart data={data} range={shown} onPick={pick} />
      <p className="text-small text-body">{start !== null ? "Now choose the last year." : "Type the years, or choose a first and a last year on the chart."}</p>
    </div>
  );
}

/** The Band panel: a check box for each of the six groups, each in its band's colour. "All bands" clears them. */
export function BandPanel({ data, id, onAllBands }: { data: ShowFilterData; id: string; onAllBands?: () => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">Band</legend>
      {data.bands.map((chip) => (
        <label key={chip.value} htmlFor={`${id}-band-${chip.value}`} className={`${groupThemeClass(chip.value as BandGroup)} flex min-h-11 cursor-pointer items-center gap-3 text-ink`}>
          <input id={`${id}-band-${chip.value}`} type="checkbox" name="band" value={chip.value} defaultChecked={chip.chosen} className="size-5 accent-band-ink" />
          <span aria-hidden="true" className="size-3 shrink-0 rounded-full bg-band-bar" />
          <span>
            {chip.label} <span className="text-small text-body">({chip.count})</span>
          </span>
        </label>
      ))}
      {onAllBands ? (
        <button type="button" onClick={onAllBands} className={`${LINK} inline-flex min-h-11 cursor-pointer items-center self-start text-small`}>
          All bands
        </button>
      ) : (
        <Link href={listHref(SHOWS_LIST, { ...data.query, band: [], page: 1 })} scroll={false} className={`${LINK} inline-flex min-h-11 items-center self-start text-small`}>
          All bands
        </Link>
      )}
    </fieldset>
  );
}

/** One switch (`role="switch"`). A switch on by default sends a hidden "0" first, so that turning it off reaches the address. */
function Switch({ id, name, label, on, defaultOn }: { id: string; name: string; label: string; on: boolean; defaultOn: boolean }) {
  return (
    <label htmlFor={`${id}-${name}`} className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-ink">
      {label}
      <span className="relative inline-flex shrink-0">
        {defaultOn && <input type="hidden" name={name} value="0" />}
        <input
          id={`${id}-${name}`}
          type="checkbox"
          role="switch"
          name={name}
          value="1"
          defaultChecked={on}
          className="peer h-6 w-11 cursor-pointer appearance-none rounded-full border border-line bg-line transition-colors checked:border-band-ink checked:bg-band-ink"
        />
        <span aria-hidden="true" className="pointer-events-none absolute left-0.5 top-0.5 size-5 rounded-full bg-paper shadow-card transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/** The More filters panel: what the list includes, and what a show must have. No spoken word switch until its rule is decided (HSA-519). */
export function MorePanel({ data, id }: { data: ShowFilterData; id: string }) {
  const { query } = data;
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col">
        <legend className="text-small font-semibold text-muted">Include</legend>
        <Switch id={id} name="studio" label="Studio sessions" on={query.studio} defaultOn />
        <Switch id={id} name="interviews" label="Interviews" on={query.interviews} defaultOn />
      </fieldset>
      <fieldset className="flex flex-col">
        <legend className="text-small font-semibold text-muted">Only shows with</legend>
        <Switch id={id} name="rec" label="A recording" on={query.rec} defaultOn={false} />
        <Switch id={id} name="setlist" label="A known setlist" on={query.setlist} defaultOn={false} />
      </fieldset>
    </div>
  );
}
