"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { LABELS_LEFT_GRID } from "@/components/admin/show-editor/labels-left";
import { LINE_LABEL_CLASS } from "./styles";

// The compact parts of a dense editor (HSA-361): one fact on one line, with its label in a
// column of 120 px on the left, and the control, how sure and the cite mark after it. Inside a
// card of a record panel (HSA-527) the label sits above instead (`LabelsAbove`).

/**
 * True inside a record panel's cards (HSA-527): a fact line (`Line`, `FactLine`) puts its label
 * above its controls, as a plain field does. The show editor does not set it yet (HSA-533).
 */
const LabelsAboveContext = createContext(false);
export const LabelsAbove = LabelsAboveContext.Provider;

/**
 * True inside a group of a record page (HSA-517): a plain field (`TextField`, `SelectField`) then
 * draws as a fact line, its label left of its box. A list's rows set it back to false: a row is
 * one wrapping line of small fields, each with its label above.
 */
const LabelsLeftContext = createContext(false);
export const LabelsLeft = LabelsLeftContext.Provider;
export const useLabelsLeft = () => useContext(LabelsLeftContext);

interface LineProps {
  /** The fact's name, in the label column. */
  label: ReactNode;
  /** The control the label names: the label becomes a `<label for>`. */
  htmlFor?: string;
  /** The id of the label, for a group that is named by it (`aria-labelledby`). */
  labelId?: string;
  /** Small text under the control, in the control's column. */
  hint?: ReactNode;
  /** The hint runs under the whole line, the label column too: for a narrow column, where it would take many lines. */
  wideHint?: boolean;
  children: ReactNode;
}

/**
 * One fact on one line: the label on the left, then its controls. They wrap inside their own
 * column, so the label column stays clear. Below 640 px the label sits above the controls. The
 * column's width is the show editor's (`LABELS_LEFT_GRID`). Inside a card (`LabelsAbove`) the
 * label always sits above the controls.
 */
export function Line({ label, htmlFor, labelId, hint, wideHint = false, children }: LineProps) {
  const above = useContext(LabelsAboveContext);
  const labelClass = `${LINE_LABEL_CLASS} self-start`;
  return (
    <div className={above ? "flex min-w-0 flex-col" : LABELS_LEFT_GRID}>
      {htmlFor ? (
        <label htmlFor={htmlFor} id={labelId} className={labelClass}>
          {label}
        </label>
      ) : (
        <span id={labelId} className={labelClass}>
          {label}
        </span>
      )}
      <div className="flex min-w-0 flex-col">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">{children}</div>
        {wideHint ? null : hint}
      </div>
      {wideHint && hint ? <div className={above ? undefined : "sm:col-span-2"}>{hint}</div> : null}
    </div>
  );
}

/** The hint of a field, as small text (12 px) under its control. */
export function LineHint({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="text-label font-normal text-muted">
      {children}
    </p>
  );
}

const SEGMENT =
  "relative -ml-px inline-flex min-h-8 cursor-pointer items-center border border-muted bg-paper px-1 text-small text-body first:ml-0 first:rounded-l-control last:rounded-r-control hover:bg-surface has-[:checked]:z-[1] has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:font-semibold has-[:checked]:text-paper has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:z-[2] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold-darker";

interface SegmentedProps {
  /** The group's name, on the line's label. */
  label: string;
  options: ReadonlyArray<readonly [string, string]>;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** What follows the group on its line: a cite mark. */
  after?: ReactNode;
}

/**
 * A choice of a few options as one row of buttons. It is a group of native radios, so arrow keys
 * move the choice and a screen reader reads a radio group with its name.
 */
export function Segmented({ label, options, value, onChange, disabled, after }: SegmentedProps) {
  const id = useId();
  return (
    <Line label={label} labelId={`${id}-label`}>
      <div role="radiogroup" aria-labelledby={`${id}-label`} className="inline-flex flex-wrap">
        {options.map(([option, text]) => (
          <label key={option} className={SEGMENT}>
            {/* The radio covers its button, so a click lands on the radio itself. */}
            <input
              type="radio"
              name={id}
              value={option}
              checked={value === option}
              disabled={disabled}
              onChange={() => onChange(option)}
              className="absolute inset-0 m-0 cursor-pointer appearance-none opacity-0"
            />
            {text}
          </label>
        ))}
      </div>
      {after}
    </Line>
  );
}
