"use client";

import { useId, type ReactNode } from "react";
import { Line } from "@/components/admin/ui/compact";
import { COMPACT_INPUT_CLASS } from "@/components/admin/ui/styles";

/** The options of a select, from a list of values and their words (the search form, the filter chips). */
export function OptionList({ options }: { options: ReadonlyArray<{ value: string; label: string }> }) {
  return options.map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ));
}

/** A select sized to its content. */
function Select({ id, options, value, onChange, label, className = "" }: { id?: string; options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void; label?: string; className?: string }) {
  return (
    <select id={id} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${COMPACT_INPUT_CLASS} ${className}`}>
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}

/**
 * A labelled list of choices, on one line: the label, then the select, then `after` (a cite
 * mark). The label should name the record, so each control has its own name.
 */
export function Choices({ options, value, onChange, label, after, className }: { options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void; label: string; after?: ReactNode; className?: string }) {
  const id = useId();
  return (
    <Line label={label} htmlFor={id}>
      <Select id={id} options={options} value={value} onChange={onChange} className={className} />
      {after}
    </Line>
  );
}

/** A select with no label on the screen, for a table cell whose column heading names it. `label` is its name. */
export function CellChoice(props: { options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void; label: string; className?: string }) {
  return <Select {...props} />;
}

/** A label and its select inside a line, for two choices that share one line (the versions). */
export function InlineChoice({ options, value, onChange, label, className }: { options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void; label: string; className?: string }) {
  const id = useId();
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <label htmlFor={id} className="text-small font-semibold text-body">
        {label}
      </label>
      <Select id={id} options={options} value={value} onChange={onChange} className={className} />
    </span>
  );
}
