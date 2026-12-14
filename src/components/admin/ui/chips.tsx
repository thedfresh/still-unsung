"use client";

import { CHOICE_CHIP_CLASS, TOGGLE_CHIP_CLASS } from "@/components/admin/ui/styles";

/**
 * A toggle chip in a card (HSA-534): a fact that is on or off ("Cut at the start", "Gaps"). Off,
 * a dashed outline; on, the doubt tint with ✓. Its state is `aria-pressed`, so a screen reader
 * hears it without the mark.
 */
export function ToggleChip({ label, on, onChange, disabled, title }: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; title?: string }) {
  return (
    <button type="button" aria-pressed={on} title={title} disabled={disabled} className={TOGGLE_CHIP_CLASS} onClick={() => onChange(!on)}>
      {label}
      {on ? <span aria-hidden="true">✓</span> : null}
    </button>
  );
}

/**
 * A choice of a fixed list in a card, drawn as a chip ("Complete ▾"): a select, so the keyboard and
 * a screen reader use it as one. `label` names it ("Extent of …"). Never for a record: a record is
 * picked with the record picker.
 */
export function ChipSelect({ label, options, value, onChange, disabled }: { label: string; options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={`${CHOICE_CHIP_CLASS} cursor-pointer`}>
      {options.map(([key, words]) => (
        <option key={key} value={key}>
          {words}
        </option>
      ))}
    </select>
  );
}
