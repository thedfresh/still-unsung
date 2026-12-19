"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { groupThemeClass } from "@/lib/band-theme";
import type { BandGroup } from "@/lib/band-group";
import { showCountWords } from "@/lib/shows/show-list";
import type { YearSpan } from "@/lib/validation/show-list";

/**
 * A pill's panel (HSA-593): a small box under the pill row, closed by Done. Not modal: the list
 * stays live behind it. A period page's Years panel names its button by what it does (`doneLabel`).
 * On a phone (`sheet`, HSA-598) it is a bottom sheet: a grab bar and the filter's name on top, and
 * one full-width button at the foot that reads `sheet` and closes it.
 */
export function PillPanel({ id, label, onDone, doneLabel = "Done", sheet = null, children }: { id: string; label: string; onDone: () => void; doneLabel?: string; sheet?: string | null; children: ReactNode }) {
  return (
    <div id={id} role="dialog" aria-label={label} className="flex flex-col gap-3">
      {sheet !== null && (
        <div className="flex flex-col gap-2">
          <span aria-hidden="true" data-grab-bar className="h-1 w-10 self-center rounded-full bg-line" />
          <h2 className="font-semibold text-ink">{label}</h2>
        </div>
      )}
      {children}
      {sheet === null ? (
        <div className="flex justify-end">
          <button type="button" onClick={onDone} className="min-h-9 cursor-pointer rounded-control bg-ink px-4 text-small font-semibold text-paper hover:bg-gold-darker">
            {doneLabel}
          </button>
        </div>
      ) : (
        <button type="button" onClick={onDone} className="min-h-11 w-full cursor-pointer rounded-control bg-ink px-4 font-semibold text-paper hover:bg-gold-darker">
          {sheet}
        </button>
      )}
    </div>
  );
}

/** One choice of a check-box list: its value, its words, its count under the other filters, ticked or not. */
export interface CheckChoice<V extends string> {
  value: V;
  label: string;
  count: number;
  chosen: boolean;
}

/** The Band and Kind of show panels' list: a check box per choice, with its count. A band shows its colour dot. None ticked means all. */
export function CheckList<V extends string>({ legend, choices, dots, onToggle }: { legend: string; choices: readonly CheckChoice<V>[]; dots?: boolean; onToggle: (value: V) => void }) {
  return (
    <fieldset className="flex flex-col">
      <legend className="sr-only">{legend}</legend>
      {choices.map((choice) => (
        <label key={choice.value} className={`${dots ? groupThemeClass(choice.value as BandGroup) : ""} flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 text-ink hover:bg-surface sm:min-h-10`}>
          <input type="checkbox" checked={choice.chosen} onChange={() => onToggle(choice.value)} className="size-4 shrink-0 accent-ink" />
          {dots && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-band-bar" />}
          <span className={choice.chosen ? "font-semibold" : ""}>{choice.label}</span>
          <span className="ml-auto text-small text-muted tabular-nums">{choice.count}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** A slider handle. */
type Handle = "from" | "to";

/** Half a handle's width in px: a range input's handle centre runs from this far inside each end. */
const HANDLE_HALF = 10;

/**
 * Which handle a press or drag at `year` moves (HSA-598): the nearer one. Where both handles sit on
 * one year and the pointer is on them, null: the first move decides (left moves From, right moves To).
 */
export function nearestHandle(year: number, from: number, to: number): Handle | null {
  if (year < from) return "from";
  if (year > to) return "to";
  if (from === to) return null;
  return year - from <= to - year ? "from" : "to";
}

/** The bars of the Years panel: one per year, its count above it in small figures. */
function YearBars({ bars, from, to }: { bars: readonly { year: number; count: number }[]; from: number; to: number }) {
  const most = Math.max(1, ...bars.map((bar) => bar.count));
  return (
    <ul aria-label="Shows per year" className="flex h-28 items-end gap-px">
      {bars.map((bar) => {
        const chosen = bar.year >= from && bar.year <= to;
        return (
          <li key={bar.year} title={`${bar.year}: ${showCountWords(bar.count)}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5">
            {bar.count > 0 && (
              <span aria-hidden="true" data-bar-count className="rotate-180 text-[0.5625rem] leading-none text-muted tabular-nums [writing-mode:vertical-rl]">
                {bar.count}
              </span>
            )}
            <span aria-hidden="true" className={`block w-full shrink-0 rounded-t-sm ${chosen ? "bg-ink" : "bg-tan"}`} style={{ height: bar.count === 0 ? 0 : `max(2px, calc((100% - 1.75rem) * ${bar.count / most}))` }} />
            <span className="sr-only">{`${bar.year}: ${showCountWords(bar.count)}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The Years panel's body (HSA-593): a bar per year with its count above it (HSA-598), which follows
 * the other filters, and one slider with two handles (two range inputs on one track, each a
 * keyboard control). The chosen years are dark. No dropdowns. The track takes the pointer itself and
 * moves the nearer handle (`nearestHandle`), so handles that meet never stick. On a phone the track
 * is 44 px high.
 */
export function YearsChooser({ bars, span, from, to, onYears }: { bars: readonly { year: number; count: number }[]; span: YearSpan; from: number; to: number; onYears: (from: number, to: number) => void }) {
  const inRange = bars.filter((bar) => bar.year >= from && bar.year <= to).reduce((sum, bar) => sum + bar.count, 0);
  const width = Math.max(1, span.last - span.first);
  const at = (year: number) => `${((year - span.first) / width) * 100}%`;
  const inputs = { from: useRef<HTMLInputElement>(null), to: useRef<HTMLInputElement>(null) };
  // The handle a pointer moves: a handle, "wait" while both sit on one year, or null with no pointer down.
  const grab = useRef<Handle | "wait" | null>(null);

  function yearAt(event: PointerEvent<HTMLDivElement>): number {
    const box = event.currentTarget.getBoundingClientRect();
    const run = box.width - 2 * HANDLE_HALF;
    const ratio = run > 0 ? Math.min(1, Math.max(0, (event.clientX - box.left - HANDLE_HALF) / run)) : 0;
    return Math.round(span.first + ratio * width);
  }

  function move(handle: Handle, year: number) {
    grab.current = handle;
    inputs[handle].current?.focus({ preventScroll: true });
    if (handle === "from") onYears(Math.min(year, to), to);
    else onYears(from, Math.max(year, from));
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const year = yearAt(event);
    const handle = nearestHandle(year, from, to);
    if (handle) move(handle, year);
    else grab.current = "wait";
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!grab.current) return;
    const year = yearAt(event);
    const handle = grab.current === "wait" ? nearestHandle(year, from, to) : grab.current;
    if (handle) move(handle, year);
  }

  const release = () => void (grab.current = null);
  const slider = (handle: Handle, label: string, value: number, onChange: (year: number) => void) => (
    <input ref={inputs[handle]} type="range" aria-label={label} min={span.first} max={span.last} step={1} value={value} onChange={(event) => onChange(Number(event.target.value))} className="year-slider absolute inset-x-0 top-1/2 z-10 h-6 w-full -translate-y-1/2" />
  );

  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-display text-lead font-semibold text-ink tabular-nums">{from === to ? from : `${from}–${to}`}</span>
        <span className="text-small text-body">{showCountWords(inRange)}</span>
      </p>
      <YearBars bars={bars} from={from} to={to} />
      <div data-year-track onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={release} onPointerCancel={release} className="relative h-11 cursor-pointer touch-none sm:h-6">
        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-sand" />
        <span aria-hidden="true" className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-ink" style={{ left: at(from), right: `calc(100% - ${at(to)})` }} />
        {slider("from", "From year", from, (year) => onYears(Math.min(year, to), to))}
        {slider("to", "To year", to, (year) => onYears(from, Math.max(year, from)))}
      </div>
      <p aria-hidden="true" className="flex justify-between text-label text-muted tabular-nums">
        <span>{span.first}</span>
        <span>{span.last}</span>
      </p>
    </div>
  );
}
