"use client";

import { createContext, useContext, type ReactNode } from "react";
import { BUTTON_CLASS, CARD_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, FIELD_CLASS, INPUT_CLASS } from "@/components/admin/ui/styles";
import { IconAction } from "@/components/admin/ui/icon-action";
import type { Choice, DateText } from "@/lib/records/edit-types";

/** The plain controls of the record editors: a label above a text box, a list or a check box. */

export const SECTION = "flex flex-col gap-3";
export const CARD = "flex min-w-0 flex-col gap-3 rounded-card border border-line bg-paper p-3";
export const BUTTON = BUTTON_CLASS.secondary;

export function TextField({ label, value, onChange, hint, rows, inputMode }: { label: string; value: string; onChange: (value: string) => void; hint?: string; rows?: number; inputMode?: "numeric" }) {
  return (
    <label className={FIELD_CLASS}>
      {label}
      {rows ? (
        <textarea value={value} rows={rows} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS} />
      ) : (
        <input value={value} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS} />
      )}
      {hint ? <span className="text-small font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

/** The address of a record (item 175). A change keeps the old address, which forwards to the new one. */
export function SlugField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <TextField label="Address (slug)" value={value} onChange={onChange} hint="Lowercase letters a-z, digits 0-9 and single dashes. The old address keeps forwarding." />;
}

export function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<[string, string]> }) {
  return (
    <label className={FIELD_CLASS}>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS}>
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export const choiceOptions = (choices: Choice[]): Array<[string, string]> => choices.map((c) => [String(c.id), c.label]);

/** A check box with its label. `compact` is the 24 px look of a dense editor (HSA-361). */
export function CheckField({ label, checked, onChange, compact = false, disabled = false }: { label: string; checked: boolean; onChange: (checked: boolean) => void; compact?: boolean; disabled?: boolean }) {
  return (
    <label className={compact ? COMPACT_CHOICE_CLASS : CHOICE_CLASS}>
      <input type="checkbox" className={compact ? COMPACT_CHOICE_INPUT_CLASS : CHOICE_INPUT_CLASS} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** The button that adds a row to a list, or removes one. */
export function ListButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={`${BUTTON} self-start`} onClick={onClick}>
      {label}
    </button>
  );
}

let newRowCount = 0;

/** A key for a row that is not stored yet. */
export const newKey = (prefix: string) => `${prefix}-new-${++newRowCount}`;

/** The fields every new row has: not stored, nothing to delete. */
export const fresh = (prefix: string) => ({ key: newKey(prefix), id: null, rev: 1, removed: false });

type RowKey = { key: string; id: number | null; removed: boolean };

/** How a section changes the form's draft. `D` is the draft of one editor. */
export type Update<D> = (change: (draft: D) => D) => void;

/** Add a new row to one list of the draft. `row` holds the fields the kind of row needs. */
export function AddRow<D, L extends keyof D>({ list, label, row, update }: { list: L; label: string; row: object; update: Update<D> }) {
  return <ListButton label={label} onClick={() => update((d) => ({ ...d, [list]: [...(d[list] as unknown[]), { ...fresh(String(list)), ...row }] }))} />;
}

/** Remove a row: a stored row is marked for deletion, a new row leaves the list. */
export function RemoveRow<D, L extends keyof D>({ list, rowKey, label, update }: { list: L; rowKey: string; label: string; update: Update<D> }) {
  return <IconAction icon="remove" words={label} className="self-start" onClick={() => update((d) => ({ ...d, [list]: dropRow(d[list] as unknown as RowKey[], rowKey) }))} />;
}

/** True inside the record frame (HSA-437): a section is then a card, so the boxes inside it fall away. */
const CardsContext = createContext(false);
export const CardSections = CardsContext.Provider;

/** A section of an editor. In the record frame it is a card, and `scroll-mt` keeps its heading clear of the sticky header and jump bar. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const card = useContext(CardsContext);
  return (
    <section aria-labelledby={id} data-section={id} className={card ? `${CARD_CLASS} ${SECTION} scroll-mt-32` : SECTION}>
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The class of the box round the fields of one section: a box of its own in a plain editor, no second box inside a card. */
export function useFieldBox(): string {
  return useContext(CardsContext) ? SECTION : CARD;
}

/** Update one row of a list by its key. */
export function patchRow<T extends { key: string }>(rows: T[], key: string, patch: Partial<T>): T[] {
  return rows.map((row) => (row.key === key ? { ...row, ...patch } : row));
}

/** A removed row that was never saved leaves the list; a stored row stays, marked removed. */
export function dropRow<T extends { key: string; id: number | null; removed: boolean }>(rows: T[], key: string, removed = true): T[] {
  return rows.flatMap((row) => (row.key !== key ? [row] : row.id === null ? [] : [{ ...row, removed }]));
}

/** The words of a stored value of a fixed list: "SUNG_A_CAPPELLA" reads "sung a cappella". */
export const words = (value: string) => value.toLowerCase().replaceAll("_", " ");

export const CERTAINTIES: Array<[string, string]> = [
  ["CONFIRMED", "Confirmed"],
  ["PROBABLE", "Probable"],
  ["POSSIBLE", "Possible"],
  ["UNKNOWN", "Unknown"],
];

/** The partial date fields of a form: year, month, day, an end, the text as written and how sure. */
export function DateFields({ date, onChange, tag = "" }: { date: DateText; onChange: (date: DateText) => void; tag?: string }) {
  const set = (patch: Partial<DateText>) => onChange({ ...date, ...patch });
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label={`Year${tag}`} value={date.year} inputMode="numeric" onChange={(year) => set({ year })} />
        <TextField label={`Month${tag}`} value={date.month} inputMode="numeric" onChange={(month) => set({ month })} />
        <TextField label={`Day${tag}`} value={date.day} inputMode="numeric" onChange={(day) => set({ day })} />
        <TextField label={`End year${tag}`} value={date.endYear} inputMode="numeric" onChange={(endYear) => set({ endYear })} />
        <TextField label={`End month${tag}`} value={date.endMonth} inputMode="numeric" onChange={(endMonth) => set({ endMonth })} />
        <TextField label={`End day${tag}`} value={date.endDay} inputMode="numeric" onChange={(endDay) => set({ endDay })} />
      </div>
      <TextField label={`Date as written${tag}`} value={date.asWritten} onChange={(asWritten) => set({ asWritten })} />
      <SelectField label={`How sure is the date${tag}`} value={date.certainty} onChange={(certainty) => set({ certainty })} options={CERTAINTIES} />
    </>
  );
}
