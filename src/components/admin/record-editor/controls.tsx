"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { Line, LineHint, LabelsLeft, useLabelsLeft } from "@/components/admin/ui/compact";
import { Card } from "@/components/admin/ui/record-shell";
import { BUTTON_CLASS, CHOICE_CLASS, CHOICE_INPUT_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS, TEXT_BUTTON_CLASS, type CardKind } from "@/components/admin/ui/styles";
import { IconAction } from "@/components/admin/ui/icon-action";
import { HowSure } from "@/components/admin/ui/fact-line";
import type { Choice, DateText } from "@/lib/records/edit-types";

/** The plain controls of the record editors: a label above a text box, a list or a check box. */

export const SECTION = "flex flex-col gap-3";
/**
 * One row of a list inside a section card (HSA-455): a rule between rows, no box of its own. A
 * card never holds a card. The record frame is the only place these sections show.
 */
export const CARD = "flex min-w-0 flex-col gap-3 border-t border-line pt-3 first:border-t-0 first:pt-0";
/** The box round the fields of a section outside the record frame. */
const BOX = "flex min-w-0 flex-col gap-3 rounded-card border border-line bg-paper p-3";
export const BUTTON = BUTTON_CLASS.secondary;

export function TextField({ label, value, onChange, hint, rows, inputMode }: { label: string; value: string; onChange: (value: string) => void; hint?: string; rows?: number; inputMode?: "numeric" }) {
  const id = useId();
  if (useLabelsLeft()) {
    // In a group of a record page (HSA-517): a fact line, the label left of the box.
    return (
      <Line label={label} htmlFor={id} hint={hint ? <LineHint>{hint}</LineHint> : undefined}>
        {rows ? (
          <textarea id={id} value={value} rows={rows} onChange={(e) => onChange(e.target.value)} className={`${INPUT_CLASS} w-full`} />
        ) : (
          <input id={id} value={value} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} className={`${INPUT_CLASS} w-full`} />
        )}
      </Line>
    );
  }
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
  const id = useId();
  const select = (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS}>
      {options.map(([optionValue, text]) => (
        <option key={optionValue} value={optionValue}>
          {text}
        </option>
      ))}
    </select>
  );
  // In a group of a record page (HSA-517): a fact line, the label left of the list.
  if (useLabelsLeft()) {
    return (
      <Line label={label} htmlFor={id}>
        {select}
      </Line>
    );
  }
  return (
    <label className={FIELD_CLASS}>
      {label}
      {select}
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

/**
 * The quiet "+ Add a <thing>" button at the end of a list. `disabled` while a save runs. `hint`
 * shows beside it; `words` replaces its accessible name when the label alone is not enough.
 */
export function ListButton({ label, onClick, disabled, hint, id, words }: { label: string; onClick: () => void; disabled?: boolean; hint?: string; id?: string; words?: string }) {
  const button = (
    <button type="button" id={id} aria-label={words} disabled={disabled} className={`${TEXT_BUTTON_CLASS} self-start`} onClick={onClick}>
      <span aria-hidden="true">+&nbsp;</span>
      {label}
    </button>
  );
  if (!hint) return button;
  // A hint beside the button: what the new row may hold.
  return (
    <span className="flex flex-wrap items-center gap-2">
      {button}
      <span className={HINT_CLASS}>{hint}</span>
    </span>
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
  // The × is 28 px; its hit area reaches 44 px (HSA-449).
  return <IconAction icon="remove" words={label} className="relative self-start after:absolute after:-inset-2" onClick={() => update((d) => ({ ...d, [list]: dropRow(d[list] as unknown as RowKey[], rowKey) }))} />;
}

/** True inside the record frame (HSA-437): a section is then a card, so the boxes inside it fall away. */
const CardsContext = createContext(false);
export const CardSections = CardsContext.Provider;

interface SectionProps {
  id: string;
  title: string;
  /** The tint of the card's heading strip, by kind of information (HSA-525). Default: facts. */
  kind?: CardKind;
  /** A short note at the right of the strip. */
  note?: ReactNode;
  /** True: a small card that takes one column of the panel's grid where it has two. */
  half?: boolean;
  children: ReactNode;
}

/**
 * A section of an editor. In the record panel it is an open `Card` (HSA-527): a tinted heading
 * strip, then the fields, each under its label. Elsewhere (the design page) it is a plain titled
 * section.
 */
export function Section({ id, title, kind, note, half = false, children }: SectionProps) {
  const card = useContext(CardsContext);
  if (card) {
    return (
      <Card id={id} title={title} kind={kind} note={note} wide={!half}>
        {children}
      </Card>
    );
  }
  return (
    <section aria-labelledby={id} data-section={id} className={SECTION}>
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The class of the box round the fields of one section: a box of its own in a plain editor, no second box inside a card. */
export function useFieldBox(): string {
  return useContext(CardsContext) ? SECTION : BOX;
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

interface DateProps {
  date: DateText;
  onChange: (date: DateText) => void;
  tag?: string;
}
const patcher = (date: DateText, onChange: (date: DateText) => void) => (patch: Partial<DateText>) => onChange({ ...date, ...patch });

type DatePartKey = "year" | "month" | "day" | "endYear" | "endMonth" | "endDay";
const ALL_PARTS: Array<[DatePartKey, string]> = [
  ["year", "Year"],
  ["month", "Month"],
  ["day", "Day"],
  ["endYear", "End year"],
  ["endMonth", "End month"],
  ["endDay", "End day"],
];
const MORE_PARTS = ALL_PARTS.filter(([part]) => part !== "year" && part !== "endYear");

/** The number boxes of a date, one for each part named. */
function DateParts({ date, parts, tag, set }: { date: DateText; parts: Array<[DatePartKey, string]>; tag: string; set: (patch: Partial<DateText>) => void }) {
  return parts.map(([part, label]) => <TextField key={part} label={`${label}${tag}`} value={date[part]} inputMode="numeric" onChange={(value) => set({ [part]: value })} />);
}

/** How sure a date is, as the word after it. */
function DateSure({ date, set, tag, className }: { date: DateText; set: (patch: Partial<DateText>) => void; tag: string; className?: string }) {
  return (
    <div className={className}>
      <HowSure fact={`the date${tag}`} value={date.certainty} onChange={(certainty) => set({ certainty })} />
    </div>
  );
}

/** The short part of a date in a row's line: the year, the end year, the date as written and how sure it is. The rest is `DateMore`. */
export function DateLine({ date, onChange, tag = "" }: DateProps) {
  const set = patcher(date, onChange);
  return (
    <>
      <div className="w-24 min-w-0">
        <TextField label={`Year${tag}`} value={date.year} inputMode="numeric" onChange={(year) => set({ year })} />
      </div>
      <div className="w-24 min-w-0">
        <TextField label={`End year${tag}`} value={date.endYear} inputMode="numeric" onChange={(endYear) => set({ endYear })} />
      </div>
      <div className="w-44 min-w-0">
        <TextField label={`Date as written${tag}`} value={date.asWritten} onChange={(asWritten) => set({ asWritten })} />
      </div>
      <DateSure date={date} set={set} tag={tag} className="flex min-h-11 min-w-0 items-end" />
    </>
  );
}

/** The rest of a date, opened from a row's ⋯: month, day, and the end's month and day. */
export function DateMore({ date, onChange, tag = "" }: DateProps) {
  const set = patcher(date, onChange);
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <DateParts date={date} parts={MORE_PARTS} tag={tag} set={set} />
    </div>
  );
}

/** The partial date fields of a form: year, month, day, an end, the text as written and how sure. */
export function DateFields({ date, onChange, tag = "" }: DateProps) {
  const set = patcher(date, onChange);
  return (
    <>
      {/* The six small boxes keep their labels above, in a grid of three. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <LabelsLeft value={false}>
          <DateParts date={date} parts={ALL_PARTS} tag={tag} set={set} />
        </LabelsLeft>
      </div>
      <TextField label={`Date as written${tag}`} value={date.asWritten} onChange={(asWritten) => set({ asWritten })} />
      <DateSure date={date} set={set} tag={tag} />
    </>
  );
}
