"use client";

import { CHOICE_CLASS, CHOICE_INPUT_CLASS } from "@/components/admin/ui/styles";
import type { Choice } from "@/lib/records/edit-types";
import { togglePick, type InstrumentPick } from "@/lib/records/instrument-edits";

/**
 * A group of check boxes, one for each instrument. `stored` is the saved list, so an unchanged pick keeps its row.
 * `suggested` are instrument IDs to show in grey while nothing is picked (a person's defaults, HSA-247).
 */
export function InstrumentChecks({ legend, choices, picks, stored, onChange, suggested = [] }: { legend: string; choices: Choice[]; picks: InstrumentPick[]; stored: InstrumentPick[]; onChange: (picks: InstrumentPick[]) => void; suggested?: number[] }) {
  const grey = picks.length === 0 ? new Set(suggested) : new Set<number>();
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="font-semibold">{legend}</legend>
      {grey.size > 0 ? <p className="text-small text-muted">Grey instruments come from the person&apos;s defaults. Tick one to set the instruments of this band.</p> : null}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {choices.map((choice) => (
          <label key={choice.id} className={`${CHOICE_CLASS}${grey.has(choice.id) ? " italic text-muted" : ""}`}>
            <input
              type="checkbox"
              className={CHOICE_INPUT_CLASS}
              checked={picks.some((pick) => pick.instrumentId === choice.id)}
              onChange={(e) => onChange(togglePick(picks, stored, choice.id, e.target.checked))}
            />
            {choice.label}
            {grey.has(choice.id) ? " (default)" : ""}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
