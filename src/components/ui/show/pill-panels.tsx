"use client";

import type { ReactNode } from "react";
import { groupThemeClass } from "@/lib/band-theme";
import type { BandGroup } from "@/lib/band-group";
import { showCountWords } from "@/lib/shows/show-list";
import type { YearSpan } from "@/lib/validation/show-list";

/**
 * A pill's panel (HSA-593): a small box under the pill row, closed by Done. Not modal: the list
 * stays live behind it. A period page's Years panel names its button by what it does (`doneLabel`).
 */
export function PillPanel({ id, label, onDone, doneLabel = "Done", children }: { id: string; label: string; onDone: () => void; doneLabel?: string; children: ReactNode }) {
  return (
    <div id={id} role="dialog" aria-label={label} className="flex flex-col gap-3">
      {children}
      <div className="flex justify-end">
        <button type="button" onClick={onDone} className="min-h-9 cursor-pointer rounded-control bg-ink px-4 text-small font-semibold text-paper hover:bg-gold-darker">
          {doneLabel}
        </button>
      </div>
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
        <label key={choice.value} className={`${dots ? groupThemeClass(choice.value as BandGroup) : ""} flex min-h-10 cursor-pointer items-center gap-3 rounded-control px-2 text-ink hover:bg-surface`}>
          <input type="checkbox" checked={choice.chosen} onChange={() => onToggle(choice.value)} className="size-4 shrink-0 accent-ink" />
          {dots && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-band-bar" />}
          <span className={choice.chosen ? "font-semibold" : ""}>{choice.label}</span>
          <span className="ml-auto text-small text-muted tabular-nums">{choice.count}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * The Years panel's body (HSA-593): a bar per year with its count, which follows the other
 * filters, and one slider with two handles (two range inputs on one track, each a keyboard
 * control). The chosen years are dark. No dropdowns.
 */
export function YearsChooser({ bars, span, from, to, onYears }: { bars: readonly { year: number; count: number }[]; span: YearSpan; from: number; to: number; onYears: (from: number, to: number) => void }) {
  const most = Math.max(1, ...bars.map((bar) => bar.count));
  const inRange = bars.filter((bar) => bar.year >= from && bar.year <= to).reduce((sum, bar) => sum + bar.count, 0);
  const width = Math.max(1, span.last - span.first);
  const at = (year: number) => `${((year - span.first) / width) * 100}%`;
  // Both handles at the top end: the From handle goes on top, so it can still move down.
  const fromOnTop = from === to && to === span.last;
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-display text-lead font-semibold text-ink tabular-nums">{from === to ? from : `${from}–${to}`}</span>
        <span className="text-small text-body">{showCountWords(inRange)}</span>
      </p>
      <ul aria-label="Shows per year" className="flex h-20 items-end gap-px">
        {bars.map((bar) => {
          const chosen = bar.year >= from && bar.year <= to;
          return (
            <li key={bar.year} title={`${bar.year}: ${showCountWords(bar.count)}`} className="flex h-full min-w-0 flex-1 items-end">
              <span aria-hidden="true" className={`block w-full rounded-t-sm ${chosen ? "bg-ink" : "bg-tan"}`} style={{ height: bar.count === 0 ? 0 : `max(2px, ${(bar.count / most) * 100}%)` }} />
              <span className="sr-only">{`${bar.year}: ${showCountWords(bar.count)}`}</span>
            </li>
          );
        })}
      </ul>
      <div className="relative h-6">
        <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-sand" />
        <span aria-hidden="true" className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-ink" style={{ left: at(from), right: `calc(100% - ${at(to)})` }} />
        <input
          type="range"
          aria-label="From year"
          min={span.first}
          max={span.last}
          step={1}
          value={from}
          onChange={(event) => onYears(Math.min(Number(event.target.value), to), to)}
          className={`year-slider absolute inset-0 h-6 w-full ${fromOnTop ? "z-20" : "z-10"}`}
        />
        <input
          type="range"
          aria-label="To year"
          min={span.first}
          max={span.last}
          step={1}
          value={to}
          onChange={(event) => onYears(from, Math.max(Number(event.target.value), from))}
          className="year-slider absolute inset-0 z-10 h-6 w-full"
        />
      </div>
      <p aria-hidden="true" className="flex justify-between text-label text-muted tabular-nums">
        <span>{span.first}</span>
        <span>{span.last}</span>
      </p>
    </div>
  );
}
