"use client";

import type { ReactNode } from "react";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, FIELD_CLASS, INPUT_CLASS } from "@/components/admin/ui/styles";
import type { Choice, WorkDraft } from "@/lib/works/edit-types";

/** The plain controls of the work editor: a label above a text box, a list or a check box. */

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

export function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={CHOICE_CLASS}>
      <input type="checkbox" className={CHOICE_INPUT_CLASS} checked={checked} onChange={(e) => onChange(e.target.checked)} />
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

/** The lists of the draft whose rows are stored records. */
type RowList = "credits" | "singers" | "notes" | "citations" | "externalIds" | "references";
type Update = (change: (draft: WorkDraft) => WorkDraft) => void;

/** Add a new row to one list of the draft. `row` holds the fields the kind of row needs. */
export function AddRow({ list, label, row, update }: { list: RowList; label: string; row: object; update: Update }) {
  return <ListButton label={label} onClick={() => update((d) => ({ ...d, [list]: [...d[list], { ...fresh(list), ...row }] }))} />;
}

/** Remove a row: a stored row is marked for deletion, a new row leaves the list. */
export function RemoveRow({ list, rowKey, label, update }: { list: RowList; rowKey: string; label: string; update: Update }) {
  return <ListButton label={label} onClick={() => update((d) => ({ ...d, [list]: dropRow(d[list] as Array<{ key: string; id: number | null; removed: boolean }>, rowKey) }))} />;
}

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={SECTION}>
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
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
