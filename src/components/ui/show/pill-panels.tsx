"use client";

import type { ReactNode } from "react";
import { groupThemeClass } from "@/lib/band-theme";
import type { BandGroup } from "@/lib/band-group";

// The panel's button: dark gold with white words (HSA-618). No black fill.
const DONE = "cursor-pointer rounded-control bg-gold-darker px-4 font-semibold text-paper hover:underline";

/**
 * A pill's panel (HSA-593): a small box under the pill row, closed by Done. Not modal: the list
 * stays live behind it. Cream with a tan line, its heading in the serif (HSA-618). On a phone
 * (`sheet`, HSA-598) it is a bottom sheet: a grab bar on top, and one full-width button at the
 * foot that reads `sheet` and closes it.
 */
export function PillPanel({ id, label, onDone, sheet = null, children }: { id: string; label: string; onDone: () => void; sheet?: string | null; children: ReactNode }) {
  return (
    <div id={id} role="dialog" aria-label={label} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        {sheet !== null && <span aria-hidden="true" data-grab-bar className="h-1 w-10 self-center rounded-full bg-tan" />}
        <h2 className="font-display text-lead font-semibold text-ink">{label}</h2>
      </div>
      {children}
      {sheet === null ? (
        <div className="flex justify-end">
          <button type="button" onClick={onDone} className={`${DONE} min-h-9 text-small`}>
            Done
          </button>
        </div>
      ) : (
        <button type="button" onClick={onDone} className={`${DONE} min-h-11 w-full`}>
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
        <label key={choice.value} className={`${dots ? groupThemeClass(choice.value as BandGroup) : ""} flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 text-ink hover:bg-sand sm:min-h-10`}>
          <input type="checkbox" checked={choice.chosen} onChange={() => onToggle(choice.value)} className="size-4 shrink-0 accent-gold-darker" />
          {dots && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-band-bar" />}
          <span className={choice.chosen ? "font-semibold" : ""}>{choice.label}</span>
          <span className="ml-auto text-small text-muted tabular-nums">{choice.count}</span>
        </label>
      ))}
    </fieldset>
  );
}
