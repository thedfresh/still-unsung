"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent } from "react";
import { listHref } from "@/components/admin/list-controls";
import { FIELD_CLASS, INPUT_CLASS, LABEL_CLASS } from "@/components/admin/ui/styles";

/** How long the search box waits after the last key before it filters. */
const DEBOUNCE_MS = 300;

interface SearchProps {
  /** The page path, for example "/admin/works". */
  action: string;
  label: string;
  q: string;
  sort: string;
  /** The sort the address leaves out. */
  defaultSort: string;
  sortOptions: ReadonlyArray<{ value: string; label: string }>;
  /** An extra choice, such as the kind of place to list. `defaultValue` is the choice the address leaves out. */
  filter?: {
    name: string;
    label: string;
    value: string;
    defaultValue: string;
    options: ReadonlyArray<{ value: string; label: string }>;
  };
  /** Filters of the page that the form sends again, so a search keeps them (HSA-186), for example `place`. */
  hidden?: Record<string, string>;
  /** More choices, each under its own name in the address; the empty value is left out (HSA-404: the show list's public mark and status). */
  choices?: ReadonlyArray<{ name: string; label: string; value: string; options: ReadonlyArray<{ value: string; label: string }> }>;
}

/** One labelled select of the form. A choice applies at once. */
function Choice({ name, label, value, options, onChange }: { name: string; label: string; value: string; options: ReadonlyArray<{ value: string; label: string }>; onChange: () => void }) {
  return (
    <label className={FIELD_CLASS}>
      <span className={LABEL_CLASS}>{label}</span>
      <select name={name} defaultValue={value} className={INPUT_CLASS} onChange={onChange}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * The search box and the choices of a list page. The list filters as the user types, and a choice applies
 * at once. Every choice stays in the address. Without scripts it is a plain GET form: Enter submits it,
 * and a Search button appears.
 */
export function SearchForm({ action, label, q, sort, defaultSort, sortOptions, filter, hidden, choices = [] }: SearchProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  /** Go to the list with the form's choices, on page 1. A newer navigation replaces an older one. */
  function apply() {
    clearTimeout(timer.current);
    if (!form.current) return;
    const data = new FormData(form.current);
    const text = (name: string) => String(data.get(name) ?? "");
    const href = listHref(
      action,
      { q: text("q").trim(), sort: text("sort") || defaultSort, type: filter ? text(filter.name) : undefined, page: 1 },
      defaultSort,
      filter?.defaultValue ?? "",
      { ...hidden, ...Object.fromEntries(choices.map((choice) => [choice.name, text(choice.name)]).filter(([, value]) => value !== "")) },
    );
    // Replace the history entry, so typing adds no step for the back button.
    startTransition(() => router.replace(href, { scroll: false }));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    apply();
  }

  return (
    <form ref={form} method="get" action={action} role="search" className="flex flex-col gap-3" onSubmit={onSubmit} aria-busy={pending || undefined}>
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className={FIELD_CLASS}>
        <span className={LABEL_CLASS}>{label}</span>
        <input
          name="q"
          type="search"
          defaultValue={q}
          maxLength={100}
          className={INPUT_CLASS}
          onChange={() => {
            clearTimeout(timer.current);
            timer.current = setTimeout(apply, DEBOUNCE_MS);
          }}
        />
      </label>
      {filter ? <Choice name={filter.name} label={filter.label} value={filter.value} options={filter.options} onChange={apply} /> : null}
      {choices.map((choice) => (
        <Choice key={choice.name} {...choice} onChange={apply} />
      ))}
      <Choice name="sort" label="Sort by" value={sort} options={sortOptions} onChange={apply} />
      <noscript>
        <button type="submit" className="self-start">
          Search
        </button>
      </noscript>
    </form>
  );
}
