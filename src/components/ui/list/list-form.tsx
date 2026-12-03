import type { ReactNode } from "react";
import { BUTTON, CONTROL, FIELD } from "@/components/ui/styles";

/**
 * A list's search, sort and filter: a plain GET form, so every view is an address and works with
 * no JavaScript. The fields go in `children`.
 */
export function ListForm({ action, label, submit, children }: { action: string; label: string; submit: string; children: ReactNode }) {
  return (
    <form action={action} method="get" role="search" aria-label={label} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      {children}
      <button type="submit" className={BUTTON}>
        {submit}
      </button>
    </form>
  );
}

/**
 * A search box of a list's form. Its parameter is `q` unless `name` says otherwise. A `hint`
 * shows under the box. `wide` fills a grid cell.
 */
export function SearchField({
  id,
  name = "q",
  label,
  value,
  hint,
  wide = false,
}: {
  id: string;
  name?: string;
  label: string;
  value: string;
  hint?: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? `${FIELD} min-w-0` : FIELD}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="search"
        name={name}
        defaultValue={value}
        maxLength={100}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={wide ? `${CONTROL} w-full` : CONTROL}
      />
      {hint && (
        <span id={`${id}-hint`} className="text-small font-normal text-body">
          {hint}
        </span>
      )}
    </div>
  );
}

/** A select of a list's form: a sort or a filter. Each option is a value and its label. */
export function SelectField({ id, name, label, value, options }: { id: string; name: string; label: string; value: string; options: [string, string][] }) {
  return (
    <div className={FIELD}>
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={value} className={CONTROL}>
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The sort of a list whose rows sort by name or by the number of shows (people, places). */
export const BY_NAME_OR_SHOWS: [string, string][] = [
  ["name", "Name"],
  ["shows", "Most shows"],
];

/** The "Sort by" select of a list's form. Its parameter is `sort`. */
export function SortField({ id, value, options }: { id: string; value: string; options: [string, string][] }) {
  return <SelectField id={id} name="sort" label="Sort by" value={value} options={options} />;
}
