"use client";

import { CHOICE_CLASS, CHOICE_INPUT_CLASS } from "@/components/admin/ui/styles";
import type { Choice } from "@/lib/records/edit-types";
import { togglePick, type InstrumentPick } from "@/lib/records/instrument-edits";

/** A group of check boxes, one for each instrument. `stored` is the saved list, so an unchanged pick keeps its row. */
export function InstrumentChecks({ legend, choices, picks, stored, onChange }: { legend: string; choices: Choice[]; picks: InstrumentPick[]; stored: InstrumentPick[]; onChange: (picks: InstrumentPick[]) => void }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {choices.map((choice) => (
          <label key={choice.id} className={CHOICE_CLASS}>
            <input
              type="checkbox"
              className={CHOICE_INPUT_CLASS}
              checked={picks.some((pick) => pick.instrumentId === choice.id)}
              onChange={(e) => onChange(togglePick(picks, stored, choice.id, e.target.checked))}
            />
            {choice.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
