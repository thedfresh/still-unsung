"use client";

import { FIELD, INPUT } from "./editor-context";

/** How sure we are of a fact (the schema's `Certainty`), as the editor words it. */
export const CERTAINTY = [
  ["CONFIRMED", "Confirmed"],
  ["PROBABLE", "Probable"],
  ["POSSIBLE", "Possible"],
  ["UNKNOWN", "Not known"],
] as const;

/** A labelled list of choices. The label should name the record, so each control has its own name. */
export function Choices({ options, value, onChange, label }: { options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className={FIELD}>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
